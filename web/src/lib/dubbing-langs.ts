export const DUB_LANGUAGES: { code: string; name: string }[] = [
  { code: "en", name: "English" }, { code: "hi", name: "Hindi" }, { code: "es", name: "Spanish" },
  { code: "fr", name: "French" }, { code: "de", name: "German" }, { code: "pt", name: "Portuguese" },
  { code: "it", name: "Italian" }, { code: "ja", name: "Japanese" }, { code: "ko", name: "Korean" },
  { code: "zh", name: "Chinese (Mandarin)" }, { code: "ru", name: "Russian" }, { code: "ar", name: "Arabic" },
  { code: "tr", name: "Turkish" }, { code: "ta", name: "Tamil" }, { code: "te", name: "Telugu" },
  { code: "bn", name: "Bengali" }, { code: "mr", name: "Marathi" }, { code: "ur", name: "Urdu" },
  { code: "id", name: "Indonesian" }, { code: "vi", name: "Vietnamese" }, { code: "th", name: "Thai" },
  { code: "nl", name: "Dutch" }, { code: "pl", name: "Polish" }, { code: "sv", name: "Swedish" },
];

export const langName = (code: string | null | undefined) =>
  DUB_LANGUAGES.find((l) => l.code === code)?.name ?? (code ? code.toUpperCase() : "—");
