require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const cors = require('cors');

ffmpeg.setFfmpegPath(ffmpegPath);

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

// Route to generate stickman video
app.post('/generate-video', async (req, res) => {
    try {
        const { code, script, duration } = req.body;

        if (!script || !duration) return res.status(400).json({ error: 'Missing fields' });

        // --- 1. Call ElevenLabs TTS ---
        const ELEVEN_API_KEY = process.env.ELEVEN_API_KEY;
        const VOICE_ID = 'RaFzMbMIfqBcIurH6XF9'; // your voice id

        const ttsResponse = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
            method: 'POST',
            headers: {
                'xi-api-key': ELEVEN_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                text: script,
                voice_settings: { stability: 0.7, similarity_boost: 0.75 }
            })
        });

        if (!ttsResponse.ok) throw new Error('ElevenLabs TTS failed');
        const audioBuffer = await ttsResponse.arrayBuffer();
        const audioPath = path.join(__dirname, 'voice.mp3');
        fs.writeFileSync(audioPath, Buffer.from(audioBuffer));

        // --- 2. Merge with placeholder video ---
        const videoPath = path.join(__dirname, 'placeholder.mp4'); // for testing
        const outputPath = path.join(__dirname, 'final_output.mp4');

        ffmpeg(videoPath)
            .input(audioPath)
            .audioCodec('aac')
            .videoCodec('copy')
            .outputOptions([`-t ${duration}`]) // trim video to selected duration
            .save(outputPath)
            .on('end', () => {
                res.download(outputPath, 'stickman_video.mp4', (err) => {
                    if (err) console.log(err);
                    // Optional: clean up files
                    fs.unlinkSync(audioPath);
                    fs.unlinkSync(outputPath);
                });
            })
            .on('error', (err) => {
                console.error(err);
                res.status(500).json({ error: 'FFmpeg merge failed' });
            });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
