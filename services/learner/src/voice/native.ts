/**
 * What a student can say in Hindi, Telugu and Kannada. English is understood in every language (commands.ts, intent.ts);
 * these are added to it when the app is in one of the other three. Everything works on the phone, without the internet.
 *
 * JavaScript's \b knows only English letters, so the patterns here use whole phrases and ^ $ instead.
 */
import { getLang } from "../i18n";

export type Do =
  | "explain" | "moreTime" | "answer" | "nextTopic" | "previousTopic" | "whichTopic" | "repeat"
  | "tutor" | "teacher" | "subjects" | "chapters" | "help" | "fullApp" | "close" | "next" | "previous" | "back"
  | "restart" | "faster" | "slower" | "pause" | "continue";

/** The joiners that only change how Telugu and Kannada letters look are ignored when comparing. */
const JOINERS = /[\u200c\u200d]/g;
export const bare = (text: string): string => text.normalize("NFC").replace(JOINERS, "");
const rx = (source: string): RegExp => new RegExp(bare(source), "u");

interface Phrases {
  /** One to twenty. Each may be said in more than one way. */
  numbers: string[];
  chapter: string;
  topic: string;
  /** Words around a name that are not part of it: "open", "the chapter". */
  asking: string[];
  /** Only during an audio lesson. */
  lesson: [Do, RegExp][];
  /** Only while the lesson waits for an answer. */
  waiting: [Do, RegExp][];
  anywhere: [Do, RegExp][];
  /** Only while a chapter is open. */
  playing: [Do, RegExp][];
  yes: RegExp;
  no: RegExp;
  change: RegExp;
  /** Giving up on a message that was being said. */
  cancel: RegExp;
  leave: RegExp;
  replies: RegExp;
  /** Ways of giving a message; the first group is what to send. */
  message: RegExp[];
  mentions: RegExp;
}

const HI: Phrases = {
  numbers: ["एक|पहला|पहले", "दो|दूसरा|दूसरे", "तीन|तीसरा|तीसरे", "चार|चौथा|चौथे", "पाँच|पांच|पाँचवा|पांचवा", "छह|छः|छे|छठा", "सात|सातवा", "आठ|आठवा", "नौ|नौवा", "दस|दसवा", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस", "बीस"],
  chapter: "अध्याय|पाठ|चैप्टर",
  topic: "भाग|टॉपिक|हिस्सा",
  asking: ["खोलो", "खोलें", "खोलिए", "चलाओ", "चलाएँ", "सुनाओ", "सुनाइए", "सुनना", "पढ़ो", "पर", "जाओ", "वाला", "का", "की", "को", "मुझे", "है", "अध्याय", "पाठ", "विषय", "चाहिए", "करो"],
  lesson: [
    ["explain", rx("समझ नहीं|समझ में नहीं|नहीं समझ|समझा ?(ओ|इए|इये|एँ|एं|ना)|आसान")],
    ["nextTopic", rx("अगला (भाग|टॉपिक|हिस्सा)")],
    ["previousTopic", rx("(पिछला|पहले वाला) (भाग|टॉपिक|हिस्सा)")],
    ["whichTopic", rx("(कौन ?सा|किस) (भाग|टॉपिक|हिस्सा)|मैं कहाँ|मैं कहां")],
    ["repeat", rx("दोहरा|(फिर|दोबारा) (से )?(बोल|सुना|कह)|क्या कहा था")],
  ],
  waiting: [["moreTime", rx("(और|थोड़ा) (समय|टाइम)|रुको|अभी नहीं|तैयार नहीं")], ["answer", rx("जवाब|उत्तर|तैयार|पता है")]],
  anywhere: [
    ["tutor", rx("ट्यूटर")],
    ["teacher", rx("टीचर|शिक्षक|अध्यापक|मैडम|संदेश|जवाब आया")],
    ["subjects", rx("^(सभी |सारे )?विषय( सूची)?( दिखाओ| खोलो| खोलें| पर जाओ)?$")],
    ["chapters", rx("^(सभी |सारे )?(अध्याय|पाठ)( सूची)?( दिखाओ| खोलो| खोलें| पर जाओ)?$")],
    ["help", rx("मदद|क्या कह सकत")],
    ["fullApp", rx("पूरा ऐप|पूरी ऐप|सामान्य ऐप")],
    ["close", rx("^(बंद( करो| करें)?|होम( पर जाओ| खोलो)?|आवाज़ बंद करो)$")],
    ["next", rx("^(अगला|आगे)( अध्याय| पाठ| विषय)?$")],
    ["previous", rx("^पिछला( अध्याय| पाठ| विषय)?$")],
    ["back", rx("^(वापस|पीछे)( जाओ| चलो)?$")],
  ],
  playing: [
    ["restart", rx("शुरू से|(फिर|दोबारा) से शुरू")],
    ["faster", rx("तेज़|तेज|जल्दी बोलो")],
    ["slower", rx("धीरे|धीमा|धीमी")],
    ["pause", rx("^(रुको|रोको|रोकें|ठहरो|चुप)")],
    ["continue", rx("जारी|^चलाओ$|^चलाएँ$|आगे बढ़ाओ|शुरू करो")],
  ],
  yes: rx("^(हाँ|हां|जी|जी हाँ|जी हां|ठीक है|भेज दो|भेज दीजिए|भेजो|हाँ भेज दो|हां भेज दो)$"),
  no: rx("^(नहीं|मत|रहने दो|रद्द)"),
  change: rx("बदल|गलत|ग़लत|दोबारा|फिर से"),
  cancel: rx("^(रद्द|रद्द करो|कुछ नहीं|रहने दो)$"),
  leave: rx("^(बंद करो|बंद करें|ट्यूटर बंद करो|वापस जाओ|पाठ पर वापस चलो|अध्याय पर वापस चलें|अलविदा|बस)$"),
  replies: rx("(जवाब|संदेश|उत्तर).*(आया|आए|है क्या)|(टीचर|शिक्षक|मैडम|सर)( ने)? क्या (कहा|लिखा)"),
  message: [
    rx("^(?:मेरे |मेरी )?(?:टीचर|शिक्षक|मैडम|सर) (?:को|से) (?:बताओ|बता दो|कहो|कह दो|पूछो|पूछ लो|संदेश भेजो)(?: कि)?[\\s,:]*(.*)$"),
    rx("^(.*?)[\\s,]*(?:यह )?(?:मेरे |मेरी )?(?:टीचर|शिक्षक|मैडम|सर) (?:को|से) (?:बताओ|बता दो|कहो|कह दो|पूछो|भेज दो)$"),
  ],
  mentions: rx("टीचर|शिक्षक|मैडम|अध्यापक|ट्यूटर|संदेश"),
};

const TE: Phrases = {
  numbers: ["ఒకటి|ఒక|మొదటి", "రెండు|రెండవ|రెండో", "మూడు|మూడవ|మూడో", "నాలుగు|నాలుగవ|నాలుగో", "ఐదు|అయిదు|ఐదవ|ఐదో", "ఆరు|ఆరవ|ఆరో", "ఏడు|ఏడవ|ఏడో", "ఎనిమిది|ఎనిమిదవ", "తొమ్మిది|తొమ్మిదవ", "పది|పదవ", "పదకొండు", "పన్నెండు", "పదమూడు", "పద్నాలుగు", "పదిహేను", "పదహారు", "పదిహేడు", "పద్దెనిమిది", "పంతొమ్మిది", "ఇరవై"],
  chapter: "పాఠం|అధ్యాయం|చాప్టర్",
  topic: "భాగం|టాపిక్",
  asking: ["తెరువు", "తెరవండి", "తెరువండి", "ఓపెన్", "వినిపించు", "వినిపించండి", "చదువు", "ప్లే", "చేయి", "చేయండి", "పాఠం", "పాఠాన్ని", "అధ్యాయం", "సబ్జెక్ట్", "నాకు", "కావాలి", "కు", "వెళ్ళు"],
  lesson: [
    ["explain", rx("అర్థం (కాలేదు|కావడం లేదు|కాలే)|అర్ధం కాలేదు|వివరించ|సులభంగా")],
    ["nextTopic", rx("(తర్వాతి|తరువాతి|తర్వాత|నెక్స్ట్) (భాగం|టాపిక్)")],
    ["previousTopic", rx("(ముందటి|ముందు|వెనకటి) (భాగం|టాపిక్)")],
    ["whichTopic", rx("ఏ (భాగం|టాపిక్)|ఎక్కడ ఉన్నాను|ఎక్కడున్నాను")],
    ["repeat", rx("(మళ్ళీ|మళ్లీ|ఇంకోసారి) (చెప్ప|వినిపించ|అను)")],
  ],
  waiting: [["moreTime", rx("(ఇంకొంచెం|ఇంకా|మరికొంత) సమయం|ఆగు|ఆగండి|ఇంకా లేదు")], ["answer", rx("జవాబు|సమాధానం|సిద్ధం|తెలుసు")]],
  anywhere: [
    ["tutor", rx("ట్యూటర్")],
    ["teacher", rx("టీచర్|ఉపాధ్యాయ|మేడమ్|సందేశం")],
    ["subjects", rx("^(అన్ని )?(సబ్జెక్ట్‌లు|సబ్జెక్టులు|సబ్జెక్ట్)( చూపు| చూపించు| తెరువు| తెరవండి)?$")],
    ["chapters", rx("^(అన్ని )?(పాఠాలు|అధ్యాయాలు)( చూపు| చూపించు| తెరువు| తెరవండి)?$")],
    ["help", rx("సహాయం|ఏమి చెప్పవచ్చు|ఏం చెప్పాలి")],
    ["fullApp", rx("(పూర్తి|మొత్తం) యాప్")],
    ["close", rx("^(మూసివేయి|మూసేయి|మూయి|బంద్|బంద్ చేయి|హోమ్|హోమ్‌కు వెళ్ళు)$")],
    ["next", rx("^(తర్వాత|తరువాత|తర్వాతి|తరువాతి|ముందుకు|నెక్స్ట్)( పాఠం| అధ్యాయం| సబ్జెక్ట్| ది)?$")],
    ["previous", rx("^(ముందటి|వెనకటి|మునుపటి)( పాఠం| అధ్యాయం| సబ్జెక్ట్| ది)?$")],
    ["back", rx("^(వెనక్కి|వెనుకకు)( వెళ్ళు| వెళ్లు| వెళ్ళండి)?$")],
  ],
  playing: [
    ["restart", rx("(మొదటి|మొదలు) నుండి|(మొదటి|మొదలు) నుంచి")],
    ["faster", rx("వేగంగా|తొందరగా|త్వరగా")],
    ["slower", rx("నెమ్మదిగా|మెల్లగా")],
    ["pause", rx("^(ఆపు|ఆపండి|ఆగు|ఆగండి)")],
    ["continue", rx("కొనసాగించ|^ప్లే( చేయి)?$|మొదలుపెట్టు")],
  ],
  yes: rx("^(అవును|సరే|ఔను|పంపు|పంపండి|పంపించు|అవును పంపు|అవును పంపండి)$"),
  no: rx("^(వద్దు|కాదు|రద్దు|పంపవద్దు)"),
  change: rx("మార్చు|మార్చండి|తప్పు|మళ్ళీ|మళ్లీ"),
  cancel: rx("^(రద్దు|రద్దు చేయి|ఏమీ లేదు|ఏమీ వద్దు|వద్దులే)$"),
  leave: rx("^(మూసివేయి|మూసేయి|ట్యూటర్ మూసివేయి|వెనక్కి వెళ్ళు|వెనక్కి వెళ్లు|పాఠానికి తిరిగి వెళ్ళు|బై|చాలు)$"),
  replies: rx("(జవాబు|సందేశం|సమాధానం|జవాబులు).*(వచ్చింద|వచ్చాయ|ఉందా|ఉన్నాయా)|టీచర్ (ఏమి|ఏం) (చెప్పారు|రాశారు)|టీచర్ జవాబిచ్చారా"),
  message: [
    rx("^(?:మా |నా )?(?:టీచర్|మేడమ్|సార్)[‌]?(?:కు|కి|ను)? (?:చెప్పు|చెప్పండి|అడుగు|అడగండి|సందేశం పంపు)(?: అని)?[\\s,:]*(.+)$"),
    rx("^(.*?)[\\s,]*(?:అని )?(?:మా |నా )?(?:టీచర్|మేడమ్|సార్)[‌]?(?:కు|కి|ను) (?:చెప్పు|చెప్పండి|పంపు|పంపండి|అడుగు|అడగండి)$"),
    rx("^(?:మా |నా )?(?:టీచర్|మేడమ్|సార్)[‌]?(?:కు|కి|ను)? (?:చెప్పు|చెప్పండి|సందేశం పంపు)()$"),
  ],
  mentions: rx("టీచర్|ఉపాధ్యాయ|మేడమ్|సార్|ట్యూటర్|సందేశం"),
};

const KN: Phrases = {
  numbers: ["ಒಂದು|ಮೊದಲ|ಒಂದನೇ", "ಎರಡು|ಎರಡನೇ", "ಮೂರು|ಮೂರನೇ", "ನಾಲ್ಕು|ನಾಲ್ಕನೇ", "ಐದು|ಐದನೇ", "ಆರು|ಆರನೇ", "ಏಳು|ಏಳನೇ", "ಎಂಟು|ಎಂಟನೇ", "ಒಂಬತ್ತು|ಒಂಬತ್ತನೇ", "ಹತ್ತು|ಹತ್ತನೇ", "ಹನ್ನೊಂದು", "ಹನ್ನೆರಡು", "ಹದಿಮೂರು", "ಹದಿನಾಲ್ಕು", "ಹದಿನೈದು", "ಹದಿನಾರು", "ಹದಿನೇಳು", "ಹದಿನೆಂಟು", "ಹತ್ತೊಂಬತ್ತು", "ಇಪ್ಪತ್ತು"],
  chapter: "ಪಾಠ|ಅಧ್ಯಾಯ|ಚಾಪ್ಟರ್",
  topic: "ಭಾಗ|ಟಾಪಿಕ್",
  asking: ["ತೆರೆ", "ತೆರೆಯಿರಿ", "ಓಪನ್", "ಕೇಳಿಸಿ", "ಓದಿ", "ಪ್ಲೇ", "ಮಾಡಿ", "ಮಾಡು", "ಪಾಠ", "ಪಾಠವನ್ನು", "ಅಧ್ಯಾಯ", "ವಿಷಯ", "ನನಗೆ", "ಬೇಕು", "ಗೆ", "ಹೋಗಿ"],
  lesson: [
    ["explain", rx("ಅರ್ಥ ?(ವಾಗಲಿಲ್ಲ|ಆಗಲಿಲ್ಲ|ವಾಗುತ್ತಿಲ್ಲ|ಆಗ್ತಿಲ್ಲ)|ವಿವರಿಸ|ಸರಳವಾಗಿ")],
    ["nextTopic", rx("(ಮುಂದಿನ|ನೆಕ್ಸ್ಟ್) (ಭಾಗ|ಟಾಪಿಕ್)")],
    ["previousTopic", rx("ಹಿಂದಿನ (ಭಾಗ|ಟಾಪಿಕ್)")],
    ["whichTopic", rx("ಯಾವ (ಭಾಗ|ಟಾಪಿಕ್)|ಎಲ್ಲಿದ್ದೇನೆ|ಎಲ್ಲಿ ಇದ್ದೇನೆ")],
    ["repeat", rx("(ಮತ್ತೆ|ಮತ್ತೊಮ್ಮೆ|ಇನ್ನೊಮ್ಮೆ) (ಹೇಳ|ಕೇಳಿಸ)")],
  ],
  waiting: [["moreTime", rx("(ಇನ್ನೂ )?(ಸ್ವಲ್ಪ )?ಸಮಯ ಬೇಕು|ಇನ್ನೂ ಸ್ವಲ್ಪ|ಇನ್ನೂ ಇಲ್ಲ|ತಾಳಿ")], ["answer", rx("ಉತ್ತರ|ಸಿದ್ಧ|ಗೊತ್ತು")]],
  anywhere: [
    ["tutor", rx("ಟ್ಯೂಟರ್")],
    ["teacher", rx("ಶಿಕ್ಷಕ|ಟೀಚರ್|ಮೇಡಂ|ಸಂದೇಶ")],
    ["subjects", rx("^(ಎಲ್ಲಾ )?ವಿಷಯ(ಗಳು)?( ತೋರಿಸಿ| ತೆರೆ| ತೆರೆಯಿರಿ)?$")],
    ["chapters", rx("^(ಎಲ್ಲಾ )?(ಪಾಠಗಳು|ಅಧ್ಯಾಯಗಳು)( ತೋರಿಸಿ| ತೆರೆ| ತೆರೆಯಿರಿ)?$")],
    ["help", rx("ಸಹಾಯ|ಏನು ಹೇಳಬಹುದು")],
    ["fullApp", rx("(ಪೂರ್ಣ|ಪೂರ್ತಿ) (ಆ್ಯಪ್|ಆಪ್)")],
    ["close", rx("^(ಮುಚ್ಚು|ಮುಚ್ಚಿ|ಬಂದ್|ಬಂದ್ ಮಾಡಿ|ಹೋಮ್|ಹೋಮ್‌ಗೆ ಹೋಗಿ)$")],
    ["next", rx("^(ಮುಂದೆ|ಮುಂದಿನ|ನೆಕ್ಸ್ಟ್)( ಪಾಠ| ಅಧ್ಯಾಯ| ವಿಷಯ| ದು)?$")],
    ["previous", rx("^ಹಿಂದಿನ( ಪಾಠ| ಅಧ್ಯಾಯ| ವಿಷಯ| ದು)?$")],
    ["back", rx("^(ಹಿಂದೆ|ಹಿಂದಕ್ಕೆ)( ಹೋಗು| ಹೋಗಿ)?$")],
  ],
  playing: [
    ["restart", rx("ಮೊದಲಿನಿಂದ|ಮೊದಲಿಂದ|ಆರಂಭದಿಂದ")],
    ["faster", rx("ವೇಗವಾಗಿ|ಬೇಗ")],
    ["slower", rx("ನಿಧಾನ")],
    ["pause", rx("^(ನಿಲ್ಲಿಸು|ನಿಲ್ಲಿಸಿ|ನಿಲ್ಲು)")],
    ["continue", rx("ಮುಂದುವರಿಸ|^ಪ್ಲೇ( ಮಾಡಿ)?$|ಆರಂಭಿಸ")],
  ],
  yes: rx("^(ಹೌದು|ಸರಿ|ಕಳುಹಿಸು|ಕಳುಹಿಸಿ|ಕಳಿಸಿ|ಹೌದು ಕಳುಹಿಸಿ)$"),
  no: rx("^(ಬೇಡ|ಇಲ್ಲ|ರದ್ದು|ಕಳುಹಿಸಬೇಡ)"),
  change: rx("ಬದಲಿಸ|ತಪ್ಪು|ಮತ್ತೆ"),
  cancel: rx("^(ರದ್ದು|ರದ್ದು ಮಾಡಿ|ಏನೂ ಇಲ್ಲ|ಏನೂ ಬೇಡ)$"),
  leave: rx("^(ಮುಚ್ಚು|ಮುಚ್ಚಿ|ಟ್ಯೂಟರ್ ಮುಚ್ಚಿ|ಹಿಂದೆ ಹೋಗಿ|ಪಾಠಕ್ಕೆ ಹಿಂತಿರುಗಿ|ಬೈ|ಸಾಕು)$"),
  replies: rx("(ಉತ್ತರ|ಸಂದೇಶ|ಉತ್ತರಗಳು).*(ಬಂದಿದೆ|ಬಂದಿವೆ|ಬಂತ|ಇದೆಯ|ಇವೆಯ)|(ಶಿಕ್ಷಕರು|ಟೀಚರ್) ಏನು (ಹೇಳಿದ|ಬರೆದ)|(ಶಿಕ್ಷಕರು|ಟೀಚರ್) ಉತ್ತರಿಸಿದ"),
  message: [
    rx("^(?:ನನ್ನ |ನಮ್ಮ )?(?:ಶಿಕ್ಷಕರಿಗೆ|ಟೀಚರ್[‌]?ಗೆ|ಮೇಡಂಗೆ|ಸರ್[‌]?ಗೆ) (?:ಹೇಳು|ಹೇಳಿ|ತಿಳಿಸಿ|ಕೇಳಿ|ಸಂದೇಶ ಕಳುಹಿಸಿ)(?: ಎಂದು)?[\\s,:]*(.+)$"),
    rx("^(.*?)[\\s,]*(?:ಎಂದು )?(?:ನನ್ನ |ನಮ್ಮ )?(?:ಶಿಕ್ಷಕರಿಗೆ|ಟೀಚರ್[‌]?ಗೆ|ಮೇಡಂಗೆ|ಸರ್[‌]?ಗೆ) (?:ಹೇಳು|ಹೇಳಿ|ತಿಳಿಸಿ|ಕಳುಹಿಸಿ|ಕೇಳಿ)$"),
    rx("^(?:ನನ್ನ |ನಮ್ಮ )?(?:ಶಿಕ್ಷಕರಿಗೆ|ಟೀಚರ್[‌]?ಗೆ) (?:ಹೇಳಿ|ಸಂದೇಶ ಕಳುಹಿಸಿ)()$"),
  ],
  mentions: rx("ಶಿಕ್ಷಕ|ಟೀಚರ್|ಮೇಡಂ|ಟ್ಯೂಟರ್|ಸಂದೇಶ"),
};

const PHRASES: Record<string, Phrases> = { hi: HI, te: TE, kn: KN };
/** The phrases of the app language; undefined when it is English. */
export const phrases = (): Phrases | undefined => PHRASES[getLang()];

/** "३", "౩" and "೩" are 3. */
export const westernDigits = (text: string): string =>
  text.replace(/[\u0966-\u096f\u0c66-\u0c6f\u0ce6-\u0cef]/g, (d) => {
    const code = d.charCodeAt(0);
    return String(code - (code < 0x0c00 ? 0x0966 : code < 0x0c80 ? 0x0c66 : 0x0ce6));
  });

export function nativeNumber(word: string | undefined): number | undefined {
  const own = phrases();
  if (!own || !word) return undefined;
  const plain = bare(word);
  // "4वां", "4వ" and "4ನೇ" are still 4.
  const digits = /^(\d+)/.exec(westernDigits(plain))?.[1];
  if (digits) return Number(digits);
  const at = own.numbers.findIndex((said) => said.split("|").some((s) => bare(s) === plain));
  return at < 0 ? undefined : at + 1;
}

/** The number said just before or after the word for chapter or topic: "अध्याय 4", "నాలుగవ పాఠం". */
export function numberBeside(said: string, kind: "chapter" | "topic"): number | undefined {
  const own = phrases();
  if (!own) return undefined;
  const words = bare(said).split(" ");
  const names = bare(own[kind]).split("|");
  const at = words.findIndex((w) => names.some((n) => w.startsWith(n)));
  if (at < 0) return undefined;
  return nativeNumber(words[at + 1]) ?? nativeNumber(words[at - 1]);
}

/** A command said in the app language. `said` is already cleaned of punctuation. */
export function nativeCommand(said: string, where: { playing: boolean; lesson: boolean; waiting: boolean }): { do: Do } | { do: "topic"; n: number } | null {
  const own = phrases();
  if (!own) return null;
  const text = bare(said);
  const first = (list: [Do, RegExp][]) => {
    const found = list.find(([, pattern]) => pattern.test(text));
    return found ? { do: found[0] } : null;
  };
  if (where.playing && where.lesson) {
    const topic = numberBeside(text, "topic");
    const lesson = first(own.lesson) ?? (where.waiting ? first(own.waiting) : null);
    if (lesson) return lesson;
    if (topic !== undefined) return { do: "topic", n: topic };
  }
  return first(own.anywhere) ?? (where.playing ? first(own.playing) : null);
}

/** Finds `pattern` in text whose joiners are ignored, and returns the first group as it was written, joiners and all. */
export function written(text: string, pattern: RegExp): string | null {
  const from: number[] = [];
  let plain = "";
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\u200c" || text[i] === "\u200d") continue;
    from.push(i);
    plain += text[i];
  }
  const found = new RegExp(pattern.source, `${pattern.flags}d`).exec(plain);
  const span = found?.indices?.[1];
  if (!found) return null;
  if (!span || span[0] === span[1]) return "";
  return text.slice(from[span[0]], (from[span[1] - 1] ?? text.length - 1) + 1);
}
