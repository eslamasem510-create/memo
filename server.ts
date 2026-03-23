import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import multer from "multer";
import ffmpeg from "fluent-ffmpeg";
import ffmpegStatic from "ffmpeg-static";
import cors from "cors";

// Set ffmpeg path
if (ffmpegStatic) {
  ffmpeg.setFfmpegPath(ffmpegStatic);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Ensure uploads directory exists
  const uploadsDir = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  app.use(cors());
  app.use(express.json());

  const upload = multer({ dest: "uploads/" });

  // API: Merge Subtitles into Video
  app.post("/api/merge", upload.single("video"), (req, res) => {
    const videoFile = req.file;
    const subtitlesJson = req.body.subtitles;
    const translationType = req.body.translationType || 'burn-in';
    const subtitlePosition = req.body.subtitlePosition || 'bottom';
    const fontSizeLabel = req.body.fontSize || 'medium';
    const fontFamily = req.body.fontFamily || 'Sans';

    if (!videoFile || !subtitlesJson) {
      return res.status(400).json({ error: "Missing video or subtitles" });
    }

    // Map font size label to actual size
    const fontSizeMap: Record<string, number> = {
      'small': 14,
      'medium': 18,
      'large': 24
    };
    const fontSize = fontSizeMap[fontSizeLabel] || 18;

    // Rename file to have an extension so FFmpeg can detect format
    const originalExt = path.extname(videoFile.originalname) || ".mp4";
    const videoPathWithExt = path.resolve(videoFile.path + originalExt);
    fs.renameSync(videoFile.path, videoPathWithExt);

    const segments = JSON.parse(subtitlesJson);
    const srtPath = path.join(uploadsDir, `${videoFile.filename}.srt`);
    const outputPath = path.join(uploadsDir, `merged_${videoFile.filename}${originalExt}`);

    // Helper to format time for SRT (HH:MM:SS,mmm)
    const toSrtTime = (t: string) => {
      const parts = t.split(':');
      let h = "00", m = "00", s_ms = "00.000";
      
      if (parts.length === 3) {
        [h, m, s_ms] = parts;
      } else if (parts.length === 2) {
        [m, s_ms] = parts;
      } else {
        s_ms = t;
      }
      
      let [sec, ms] = s_ms.split('.');
      ms = (ms || '0').padEnd(3, '0').substring(0, 3);
      return `${h.padStart(2, '0')}:${m.padStart(2, '0')}:${sec.padStart(2, '0')},${ms}`;
    };

    // Create SRT content
    const srtContent = segments.map((s: any, i: number) => {
      const start = toSrtTime(s.start);
      const end = toSrtTime(s.end);
      // Combine original and translated with a newline for SRT
      const text = `${s.original}\n${s.translated}`;
      return `${i + 1}\n${start} --> ${end}\n${text}\n`;
    }).join("\n");

    fs.writeFileSync(srtPath, srtContent);

    if (translationType === 'srt') {
      return res.download(srtPath, `translated_${videoFile.originalname.split('.')[0]}.srt`, (err) => {
        // Cleanup
        try {
          if (fs.existsSync(videoPathWithExt)) fs.unlinkSync(videoPathWithExt);
          if (fs.existsSync(srtPath)) fs.unlinkSync(srtPath);
        } catch (e) {
          console.error("Cleanup error:", e);
        }
      });
    }

    // Use FFmpeg to burn subtitles using the SRT file and force_style for ASS-like styling
    // This is more robust than using ASS files directly in some environments
    const relativeSrtPath = path.relative(process.cwd(), srtPath);
    const escapedSrtPath = relativeSrtPath
      .replace(/\\/g, '/')
      .replace(/:/g, '\\:')
      .replace(/'/g, "'\\\\''");
    
    // force_style allows us to apply font, size, and background box even to SRT
    // BorderStyle=3 creates an opaque background box for maximum visibility
    const vfFilter = `subtitles=filename='${escapedSrtPath}':force_style='Fontname=${fontFamily},Fontsize=${fontSize},Alignment=2,Outline=1,Shadow=1,BorderStyle=3,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000'`;

    console.log(`[FFmpeg] Starting merge for: ${videoFile.originalname}`);
    console.log(`[FFmpeg] SRT Path: ${relativeSrtPath}`);
    console.log(`[FFmpeg] Filter: ${vfFilter}`);

    if (!fs.existsSync(srtPath)) {
      console.error(`[FFmpeg] SRT file NOT found at: ${srtPath}`);
      return res.status(500).json({ error: "Subtitle file was not created" });
    }

    ffmpeg(videoPathWithExt)
      .videoCodec('libx264')
      .audioCodec('aac')
      .outputOptions([
        "-vf", vfFilter,
        "-pix_fmt", "yuv420p",
        "-preset", "ultrafast",
        "-crf", "23",
        "-y"
      ])
      .on("start", (command) => {
        console.log("[FFmpeg] Full Command:", command);
      })
      .on("progress", (progress) => {
        if (progress.percent) {
          console.log(`[FFmpeg] Processing: ${Math.round(progress.percent)}% done`);
        }
      })
      .on("error", (err, stdout, stderr) => {
        console.error("[FFmpeg] Error:", err.message);
        console.error("[FFmpeg] Stderr:", stderr);
        
        if (!res.headersSent) {
          res.status(500).json({ 
            error: "Failed to merge subtitles", 
            details: err.message,
            stderr: stderr 
          });
        }
        
        // Cleanup on error
        try {
          if (fs.existsSync(videoPathWithExt)) fs.unlinkSync(videoPathWithExt);
          if (fs.existsSync(srtPath)) fs.unlinkSync(srtPath);
          if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        } catch (e) {
          console.error("Cleanup error:", e);
        }
      })
      .on("end", () => {
        console.log("[FFmpeg] Finished successfully.");
        if (fs.existsSync(outputPath)) {
          console.log(`[FFmpeg] Sending file: ${outputPath} (${fs.statSync(outputPath).size} bytes)`);
          res.download(outputPath, `translated_${videoFile.originalname}`, (err) => {
            if (err) {
              console.error("[FFmpeg] Download error:", err);
            }
            // Cleanup after download
            try {
              if (fs.existsSync(videoPathWithExt)) fs.unlinkSync(videoPathWithExt);
              if (fs.existsSync(srtPath)) fs.unlinkSync(srtPath);
              if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
              console.log("[FFmpeg] Cleanup completed.");
            } catch (e) {
              console.error("Cleanup error:", e);
            }
          });
        } else {
          console.error("[FFmpeg] Output file missing after success!");
          if (!res.headersSent) {
            res.status(500).json({ error: "Output file was not created" });
          }
        }
      })
      .save(outputPath);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
