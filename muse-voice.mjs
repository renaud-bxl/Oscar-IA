// Offline fixtures only. No microphone, file, credential, WebSocket or audio playback.
// Meta documentation: /docs/speech-to-text, /docs/muse-realtime-voice,
// /docs/pricing-rate-limits. The audio marker is never a file path or a URL.
import {isDeepStrictEqual} from 'node:util'

const seconds = 12
const asrCentsPerHour = 18
const voiceCentsPerMinute = 2
const asr = '/v1/asr/transcribe'
const voice = '/v1/voice/realtime'
const phrase = 'Quel format choisir pour une vidéo verticale ?'
const closed = () => Error('Muse · simulation vocale refusée.')
const check = ok => { if (!ok) throw closed() }

export function voicePlan(options) {
  const kind = options?.kind
  check(isDeepStrictEqual(options,{kind}))
  if (kind === 'transcribe') {
    // Representation of the two multipart parts, without attaching any bytes.
    const body = {
      request:{model:'muse-voice-transcribe-1.0',mode:'PUSH_TO_TALK',audioEncoding:'WAV'},
      audio:{fixture:'studio-demo',phrase,seconds,channels:1,format:'PCM16',rate:24000}
    }
    return {path:asr,body,usd:seconds*asrCentsPerHour/(3600*100),seconds}
  }
  check(kind === 'realtime')
  // Absence of session.delegation keeps secondary models and tools off.
  const body = {
    handshake:{
      model:'muse-realtime-voice-1.0',
      session:{audio:{
        input:{format:{type:'audio/pcm',rate:24000},turn_detection:{
          create_response:true,vad_settings:{type:'native_vad',endpointing_delay_ms:600}
        }},
        output:{format:{type:'audio/pcm',rate:24000}}
      }}
    },
    input:{fixture:'studio-demo',phrase,seconds},
    closeAfterMs:seconds*1000
  }
  return {path:voice,body,usd:seconds*voiceCentsPerMinute/(60*100),seconds}
}

function transcript(value) {
  check(typeof value === 'string' && value.trim() && value.length <= 2048 &&
    value.isWellFormed() && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|\b(?:https?:|data:|file:|bearer\s)/i.test(value))
  return {text:value}
}

// A single simulated turn. Elapsed time and close code are local transport
// metadata, not fields of a Meta event. Silence is part of the session cost.
function readSession(session,limit) {
  check(session?.closeCode === 1000 && session.elapsedMs === limit &&
    Array.isArray(session.events) && session.events.length <= 32)
  let time = 0, stage = 0, result
  for (const {atMs,event} of session.events) {
    check(Number.isSafeInteger(atMs) && atMs >= time && atMs <= limit)
    time = atMs
    const {type,message} = event
    check(type === message?.type)
    if (stage === 0 && type === 'session.created') stage = 1
    else if (stage === 1 && type === 'conversation.item.input_audio_transcription.completed') {
      check(message.transcript === phrase)
      stage = 2
    } else if (stage === 2 && type === 'response.created') stage = 3
    else if (stage === 3 && type === 'response.output_audio.delta') continue
    else if (stage === 3 && type === 'response.output_audio_transcript.done') {
      result = transcript(message.transcript)
      stage = 4
    } else throw closed()
  }
  check(stage === 4)
  return result
}

export async function sendVoice(request,plan) {
  try {
    const recording = plan?.path === asr
    const expected = voicePlan({kind:recording?'transcribe':'realtime'})
    check(isDeepStrictEqual(plan,expected))
    const {path,body} = expected
    const reply = await request(recording?'POST':'WS',path,body)
    if (!recording) return readSession(reply,seconds*1000)
    check(reply?.status === 200 && !reply.redirected &&
      reply.headers.get('content-type')?.split(';')[0] === 'application/json')
    const value = await reply.json()
    check(!value.error && value.audioDurationMs === seconds*1000 && Array.isArray(value.turns) && value.turns.length === 0)
    return transcript(value.transcript)
  } catch {
    // Never echo an untrusted diagnostic into the UI.
    throw closed()
  }
}

export function voiceMock() {
  return async (method,path,body) => {
    if (method === 'POST' && path === asr) {
      check(isDeepStrictEqual(body,voicePlan({kind:'transcribe'}).body))
      return Response.json({sessionId:'studio-demo',audioDurationMs:seconds*1000,turns:[],transcript:phrase})
    }
    check(method === 'WS' && path === voice && isDeepStrictEqual(body,voicePlan({kind:'realtime'}).body))
    const frame = (atMs,type,fields={}) => ({atMs,event:{type,message:{type,...fields}}})
    return {closeCode:1000,elapsedMs:body.closeAfterMs,events:[
      frame(0,'session.created'),
      frame(3900,'conversation.item.input_audio_transcription.completed',{transcript:phrase}),
      frame(4000,'response.created'),
      frame(8000,'response.output_audio_transcript.done',{transcript:'Le format 9:16 convient à une vidéo verticale.'})
    ]}
  }
}
