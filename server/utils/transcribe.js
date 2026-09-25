const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);
const OpenAI = require('openai');

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

/**
 * Extract audio from a video file using ffmpeg
 * @param {string} videoPath 
 * @returns {Promise<string>} path to the extracted mp3 file
 */
async function extractAudio(videoPath) {
  const audioPath = videoPath.replace(/\.webm|\.mp4/g, '.mp3');
  
  if (fs.existsSync(audioPath)) {
    return audioPath;
  }

  console.log(`Extracting audio from ${videoPath} to ${audioPath}...`);
  // -y overwrites without asking
  // -q:a 0 sets VBR quality to highest
  const command = `ffmpeg -y -i "${videoPath}" -q:a 0 -map a "${audioPath}"`;
  
  try {
    await execPromise(command);
    return audioPath;
  } catch (error) {
    console.error('Failed to extract audio:', error);
    throw new Error('Audio extraction failed');
  }
}

/**
 * Generate a transcription using OpenAI Whisper
 * If no API key is provided, returns a realistic mocked transcript.
 * @param {string} audioPath 
 * @param {number} totalDuration duration in milliseconds
 * @returns {Promise<Array>} array of { text, start, end }
 */
async function generateTranscript(audioPath, totalDuration = 60000) {
  if (!openai) {
    console.log('No OPENAI_API_KEY found, generating mock transcript.');
    return generateMockTranscript(totalDuration);
  }

  try {
    console.log(`Sending ${audioPath} to OpenAI Whisper API...`);
    // Create a read stream for the API
    const fileStream = fs.createReadStream(audioPath);
    
    const response = await openai.audio.transcriptions.create({
      file: fileStream,
      model: 'whisper-1',
      response_format: 'verbose_json', // Gets timestamps
      timestamp_granularities: ['segment']
    });
    
    // Clean up the audio file to save space
    if (fs.existsSync(audioPath)) {
      fs.unlinkSync(audioPath);
    }

    // Map whisper segments to our transcript format
    if (response.segments) {
      return response.segments.map(seg => ({
        text: seg.text.trim(),
        start: seg.start * 1000,
        end: seg.end * 1000
      }));
    }
    
    return [];
  } catch (error) {
    console.error('OpenAI Transcription failed:', error);
    throw new Error('Transcription failed');
  }
}

/**
 * Generate a mock transcript based on the total duration
 */
function generateMockTranscript(totalDurationMs) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const segments = [];
      let currentTime = 0;
      
      const phrases = [
        "So when we think about building scalable applications,",
        "the first thing that comes to mind is the infrastructure.",
        "Exactly, and if you look at how Riverside does it,",
        "they handle local recording in the browser to ensure high quality.",
        "Right! Because network drops shouldn't ruin the podcast.",
        "And that's why we're implementing the IndexedDB backup.",
        "I totally agree. What about the editing phase?",
        "We can use wavesurfer.js to visualize the tracks on a canvas.",
        "That looks amazing. Let's add AI transcription too.",
        "Yes, OpenAI Whisper is perfect for generating show notes."
      ];

      let phraseIndex = 0;
      
      while (currentTime < totalDurationMs && phraseIndex < phrases.length * 3) {
        // Random segment duration between 2 to 5 seconds
        const segDuration = Math.floor(Math.random() * 3000) + 2000;
        
        // Stop if we exceed the total duration
        if (currentTime + segDuration > totalDurationMs) break;
        
        segments.push({
          text: phrases[phraseIndex % phrases.length],
          start: currentTime,
          end: currentTime + segDuration
        });
        
        // Add a 1 to 3 second pause between speaking
        currentTime += segDuration + (Math.floor(Math.random() * 2000) + 1000);
        phraseIndex++;
      }
      
      resolve(segments);
    }, 2000); // Simulate API delay
  });
}

/**
 * Generate AI show notes from a transcript
 * @param {Array} transcript Array of {text, start, end}
 * @returns {Promise<string>} Markdown formatted show notes
 */
async function generateShowNotes(transcript) {
  if (!transcript || transcript.length === 0) {
    return "No transcript available to generate show notes.";
  }

  if (!openai) {
    console.log('No OPENAI_API_KEY found, generating mock show notes.');
    // Simulate delay
    await new Promise(resolve => setTimeout(resolve, 1500));
    return `## Show Notes

### Summary
In this episode, we discussed building scalable applications and the importance of solid infrastructure. We explored how platforms like Riverside use local recording to ensure high quality despite network drops.

### Chapters
- **00:00** - Introduction to scalable applications
- **00:15** - Infrastructure deep dive
- **00:45** - Local browser recording techniques
- **01:10** - Managing IndexedDB for backups
- **01:30** - Using wavesurfer.js for editing and timeline visualization
- **02:00** - Integrating OpenAI Whisper for AI show notes

### Key Takeaways
- Always rely on local recording to prevent network drops from ruining audio.
- WebRTC is great for live communication, but you need a fallback like IndexedDB for the actual source files.
- Visual timelines significantly enhance the podcast editing experience.`;
  }

  try {
    const fullText = transcript.map(t => t.text).join(' ');
    
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: "You are an expert podcast producer. Create professional show notes from the provided transcript. Include a short summary, bulleted chapters (with estimated timestamps if possible), and 3-4 key takeaways. Use Markdown format."
        },
        {
          role: "user",
          content: fullText
        }
      ]
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error('OpenAI Show Notes generation failed:', error);
    throw new Error('Show Notes generation failed');
  }
}

module.exports = {
  extractAudio,
  generateTranscript,
  generateShowNotes
};
