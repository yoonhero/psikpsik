// Stream 1080 × 1920 PNGs to the encoder, then check the actual output.
const { spawn, execFileSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { once } = require('node:events');

async function video(output, fps, frames, snapshot) {
  const encoder = spawn('ffmpeg', [
    '-v', 'error', '-nostdin', '-n', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png',
    '-threads', '2', '-i', 'pipe:0', '-an', '-filter_threads', '1',
    '-vf', 'scale=in_range=full:out_range=limited:out_color_matrix=bt709:flags=accurate_rnd,format=yuv420p',
    '-c:v', 'libx264', '-crf', '15', '-preset', 'veryfast', '-threads', '2', '-profile:v', 'high',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-g', String(fps * 2), '-movflags', '+faststart', output,
  ], { stdio: ['pipe', 'ignore', 'inherit'] });
  async function* source() {
    for (let i = 0; i < frames; i++) yield await snapshot(i);
  }
  try {
    const [[code]] = await Promise.all([
      once(encoder, 'close'),
      pipeline(Readable.from(source(), { highWaterMark: 1 }), encoder.stdin),
    ]);
    if (code !== 0) throw new Error('FFmpeg failed with code ' + code);
  } finally {
    if (encoder.exitCode === null) encoder.kill();
  }
  const metadata = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_streams', '-of', 'json', output,
  ], { encoding: 'utf8' }));
  const v = metadata.streams[0];
  if (metadata.streams.length !== 1 || v.codec_name !== 'h264' || v.pix_fmt !== 'yuv420p' ||
    v.avg_frame_rate !== fps + '/1' || +v.nb_frames !== frames || v.width !== 1080 || v.height !== 1920)
    throw new Error('Unexpected video format or frame count in ' + output);
  return +(frames / fps).toFixed(2);
}

module.exports = { video };
