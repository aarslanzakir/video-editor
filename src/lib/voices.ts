// Voice characters for the free, offline Urdu voices (Piper, MIT-licensed models).
// Each character is one of the two Urdu voice models with its own pitch, pace and expressiveness,
// so a reel can have a deep narrator, an energetic announcer, a soft female voice, etc.

export interface VoiceCharacter {
  id: string;
  name: string;
  description: string;
  voice: string; // Piper model id in ./bin/voices
  gender: "male" | "female";
  pitch: number; // 1 = natural, <1 deeper, >1 higher
  speed: number; // 1 = natural
  expressiveness: number; // Piper noise_scale (0.33 flat … 0.9 lively)
}

export const URDU_CHARACTERS: VoiceCharacter[] = [
  { id: "fasih", name: "Fasih", description: "Natural male – clear everyday Urdu", voice: "ur_PK-fasih-medium", gender: "male", pitch: 1, speed: 1, expressiveness: 0.667 },
  { id: "announcer", name: "Ad Announcer", description: "Energetic male – shop & sale ads", voice: "ur_PK-fasih-medium", gender: "male", pitch: 1.05, speed: 1.12, expressiveness: 0.85 },
  { id: "narrator", name: "Bhari Awaz", description: "Deep male narrator – documentary, serious", voice: "ur_PK-fasih-medium", gender: "male", pitch: 0.86, speed: 0.94, expressiveness: 0.6 },
  { id: "buzurg", name: "Buzurg", description: "Older, calm male voice", voice: "ur_PK-fasih-medium", gender: "male", pitch: 0.8, speed: 0.88, expressiveness: 0.55 },
  { id: "jawan", name: "Jawan", description: "Young male – friendly, fast", voice: "ur_PK-fasih-medium", gender: "male", pitch: 1.12, speed: 1.06, expressiveness: 0.75 },
  { id: "aegis", name: "Aegis", description: "Natural female – clear and warm", voice: "ur_PK-aegis_female-medium", gender: "female", pitch: 1, speed: 1, expressiveness: 0.667 },
  { id: "khushgawar", name: "Khushgawar", description: "Bright female – promos & offers", voice: "ur_PK-aegis_female-medium", gender: "female", pitch: 1.06, speed: 1.1, expressiveness: 0.85 },
  { id: "narm", name: "Narm Awaz", description: "Soft female – Islamic, family, wishes", voice: "ur_PK-aegis_female-medium", gender: "female", pitch: 0.94, speed: 0.9, expressiveness: 0.55 },
  { id: "bhari-female", name: "Sanjeeda", description: "Lower, serious female narrator", voice: "ur_PK-aegis_female-medium", gender: "female", pitch: 0.88, speed: 0.95, expressiveness: 0.6 },
];

export const characterById = (id: string) => URDU_CHARACTERS.find((c) => c.id === id);
