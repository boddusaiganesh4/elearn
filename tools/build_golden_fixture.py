#!/usr/bin/env python3
"""Regenerates contracts/fixtures/* (deterministic; no ffmpeg needed). The fixture is ORIGINAL sample text written for this project (not NCERT).
Hindi wording is illustrative and must be reviewed by a native speaker before any demo.
Run: python tools/build_golden_fixture.py
"""
import base64
import hashlib
import json
import math
import random
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FX = ROOT / "contracts" / "fixtures"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from validate_pack import content_hash  # noqa: E402

CH = "how-plants-make-food"
T = lambda tid, txt: f"[[{tid}|{txt}]]"  # noqa: E731
PS, CL = T("photosynthesis", "प्रकाश संश्लेषण"), T("chlorophyll", "क्लोरोफिल")


def sent(pid, n, source, standard, simple, status="verified", conf=0.95):
    return {"id": f"{pid}.s{n:02d}", "source": source, "standard": standard, "simple": simple, "status": status, "confidence": conf}


def build_content(v):
    s2 = "पत्तियों में {c} होता है, जो एक हरा पदार्थ है और सूर्य के प्रकाश को ग्रहण करता है।".format(c=CL)
    if v == 2:  # one sentence improved in v2 to exercise delta updates
        s2 = "पत्तियों में {c} नाम का हरा पदार्थ होता है, जो सूर्य के प्रकाश को ग्रहण करता है।".format(c=CL)
    return {
        "schemaVersion": "1.0", "chapterId": CH,
        "title": {"source": "How plants make food", "target": "पौधे भोजन कैसे बनाते हैं"},
        "sourceLanguage": "en", "targetLanguage": "hi",
        "paragraphs": [
            {"id": "p001", "kind": "heading", "headingLevel": 1, "sentences": [sent("p001", 1, "How plants make food", "पौधे भोजन कैसे बनाते हैं", "पौधे अपना खाना कैसे बनाते हैं")]},
            {"id": "p002", "kind": "text", "sentences": [
                sent("p002", 1, "Plants make their own food using sunlight, water and carbon dioxide.", "पौधे सूर्य के प्रकाश, जल और कार्बन डाइऑक्साइड की सहायता से अपना भोजन स्वयं बनाते हैं।", "पौधे धूप, पानी और हवा की एक गैस से अपना खाना खुद बनाते हैं।"),
                sent("p002", 2, "This process is called photosynthesis.", f"इस प्रक्रिया को {PS} कहते हैं।", f"इस काम को {PS} कहते हैं।")]},
            {"id": "p003", "kind": "text", "sentences": [
                sent("p003", 1, "Photosynthesis happens mostly in the leaves.", f"{PS} मुख्य रूप से पत्तियों में होता है।", f"{PS} ज़्यादातर पत्तियों में होता है।"),
                sent("p003", 2, "Leaves contain chlorophyll, a green substance that captures sunlight.", s2, f"पत्तियों में {CL} नाम का हरा पदार्थ होता है। यह धूप को पकड़ता है।")]},
            {"id": "p004", "kind": "equation", "equationId": "overall-reaction", "sentences": [
                sent("p004", 1, "The overall reaction is shown below.", "कुल अभिक्रिया नीचे दिखाई गई है।", "पूरी क्रिया नीचे लिखी है।")]},
            {"id": "p005", "kind": "figure", "figureId": "leaf-gas-exchange", "sentences": [
                sent("p005", 1, "A leaf takes in carbon dioxide and gives out oxygen.", "पत्ती कार्बन डाइऑक्साइड लेती है और ऑक्सीजन छोड़ती है।", "पत्ती हवा से कार्बन डाइऑक्साइड लेती है और ऑक्सीजन बाहर निकालती है।")]},
        ],
        "equations": [{"id": "overall-reaction", "latex": "6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2",
                       "mathml": "<math><mrow><mn>6</mn><msub><mi>CO</mi><mn>2</mn></msub><mo>+</mo><mn>6</mn><msub><mi>H</mi><mn>2</mn></msub><mi>O</mi><mo>→</mo><msub><mi>C</mi><mn>6</mn></msub><msub><mi>H</mi><mn>12</mn></msub><msub><mi>O</mi><mn>6</mn></msub><mo>+</mo><mn>6</mn><msub><mi>O</mi><mn>2</mn></msub></mrow></math>",
                       "spoken": ["छह कार्बन डाइऑक्साइड के अणु और छह जल के अणु मिलते हैं।", "प्रकाश की ऊर्जा से ये एक ग्लूकोज़ अणु और छह ऑक्सीजन के अणु बनाते हैं।"]}],
        "figures": [{"id": "leaf-gas-exchange", "file": "media/leaf-gas-exchange.svg", "alt": "पत्ती में गैसों के आने और जाने को दिखाने वाला चित्र",
                     "longDescription": "एक हरी पत्ती का सरल चित्र। बाईं ओर से एक तीर पत्ती के अंदर जाता है और दाईं ओर एक तीर पत्ती से बाहर आता है। दोनों तीरों के पास एक-एक गैस का नाम लिखा है।"}],
    }


GLOSSARY = {"schemaVersion": "1.0", "chapterId": CH, "glossaryVersion": 1, "terms": [
    {"id": "photosynthesis", "en": "photosynthesis", "localized": "प्रकाश संश्लेषण", "definition": "वह क्रिया जिसमें पौधे धूप की मदद से अपना भोजन बनाते हैं।", "example": "जैसे आप रसोई में खाना पकाते हैं, वैसे ही पौधा पत्तियों में अपना खाना पकाता है।", "status": "locked", "paragraphIds": ["p002", "p003"]},
    {"id": "chlorophyll", "en": "chlorophyll", "localized": "क्लोरोफिल", "definition": "पत्तियों का हरा पदार्थ जो धूप को पकड़ता है।", "example": "पत्ती का हरा रंग इसी की वजह से होता है।", "status": "locked", "paragraphIds": ["p003"]}]}

STUDY = {"schemaVersion": "1.0", "chapterId": CH,
         "summary": {"text": f"पौधे धूप, पानी और एक गैस से अपना खाना बनाते हैं। इसे {PS} कहते हैं। यह ज़्यादातर पत्तियों में होता है, जहाँ {CL} धूप को पकड़ता है।", "paragraphIds": ["p002", "p003"]},
         "workedExamples": [],
         "flashcards": [
             {"id": "card-photosynthesis", "front": "प्रकाश संश्लेषण", "back": "पौधे का धूप से भोजन बनाना", "termId": "photosynthesis", "paragraphIds": ["p002"]},
             {"id": "card-chlorophyll", "front": "क्लोरोफिल", "back": "पत्ती का हरा पदार्थ जो धूप को पकड़ता है", "termId": "chlorophyll", "paragraphIds": ["p003"]}],
         "quiz": [
             {"id": "quiz-chlorophyll-role", "type": "mcq", "stem": "पत्तियों के हरे पदार्थ का क्या काम है?",
              "options": [{"id": "a", "text": "धूप को पकड़ना"}, {"id": "b", "text": "जड़ से पानी खींचना", "ifChosen": "पानी जड़ से आता है, पर हरा पदार्थ यह काम नहीं करता। पत्तियों वाला पैराग्राफ फिर पढ़ें।"}, {"id": "c", "text": "फूल को रंग देना", "ifChosen": "इस पैराग्राफ में फूलों की बात नहीं है। देखिए हरा पदार्थ किस चीज़ को पकड़ता है।"}],
              "correctOptionId": "a", "hint": "वाक्य में 'पकड़ता है' शब्द ढूँढिए।", "explanation": "हरा पदार्थ क्लोरोफिल है और वह धूप को पकड़ता है।", "difficulty": "easy", "paragraphIds": ["p003"]},
             {"id": "quiz-where-happens", "type": "mcq", "stem": "प्रकाश संश्लेषण मुख्य रूप से कहाँ होता है?",
              "options": [{"id": "a", "text": "जड़ों में", "ifChosen": "जड़ें पानी लेती हैं, पर भोजन बनाने का मुख्य काम कहीं और होता है। पैराग्राफ फिर देखिए।"}, {"id": "b", "text": "पत्तियों में"}, {"id": "c", "text": "तने में", "ifChosen": "तना पौधे को सहारा देता है। भोजन कहाँ बनता है, यह पैराग्राफ में लिखा है।"}],
              "correctOptionId": "b", "hint": "हरे रंग वाला हिस्सा सोचिए।", "explanation": "यह क्रिया मुख्य रूप से पत्तियों में होती है।", "difficulty": "easy", "paragraphIds": ["p003"]}]}

MINDMAP = {"schemaVersion": "1.0", "chapterId": CH, "nodes": [
    {"id": "root", "parentId": None, "depth": 0, "label": "पौधे भोजन कैसे बनाते हैं", "paragraphIds": ["p002"]},
    {"id": "inputs", "parentId": "root", "depth": 1, "label": "क्या चाहिए", "paragraphIds": ["p002"]},
    {"id": "name", "parentId": "root", "depth": 1, "label": "इसका नाम", "paragraphIds": ["p002"]},
    {"id": "place", "parentId": "root", "depth": 1, "label": "कहाँ होता है", "paragraphIds": ["p003"]},
    {"id": "green", "parentId": "root", "depth": 1, "label": "हरा पदार्थ", "paragraphIds": ["p003"]},
    {"id": "card-inputs", "parentId": "inputs", "depth": 2, "label": "धूप, पानी, गैस", "definition": "पौधे को तीन चीज़ें चाहिए: धूप, पानी और कार्बन डाइऑक्साइड।", "example": "धूप में रखा पौधा तेज़ी से बढ़ता है।", "paragraphIds": ["p002"]},
    {"id": "card-name", "parentId": "name", "depth": 2, "label": "प्रकाश संश्लेषण", "definition": "धूप की मदद से भोजन बनाने की क्रिया।", "example": "पौधा पत्तियों में अपना खाना पकाता है।", "termId": "photosynthesis", "examImportant": True, "paragraphIds": ["p002"]},
    {"id": "card-place", "parentId": "place", "depth": 2, "label": "पत्तियाँ", "definition": "भोजन बनाने का मुख्य स्थान पत्तियाँ हैं।", "example": "हरी पत्तियाँ धूप की ओर मुड़ती हैं।", "paragraphIds": ["p003"]},
    {"id": "card-green", "parentId": "green", "depth": 2, "label": "क्लोरोफिल", "definition": "हरा पदार्थ जो धूप को पकड़ता है।", "example": "पत्ती का हरा रंग इसी से है।", "termId": "chlorophyll", "examImportant": True, "paragraphIds": ["p003"]}]}

QA = {"schemaVersion": "1.0", "chapterId": CH, "items": [
    {"id": "what-is-photosynthesis", "questions": ["प्रकाश संश्लेषण क्या है?", "पौधे अपना खाना कैसे बनाते हैं?", "What is photosynthesis?"], "answer": f"{PS} वह क्रिया है जिसमें पौधे धूप, पानी और कार्बन डाइऑक्साइड से अपना भोजन बनाते हैं।", "paragraphIds": ["p002"]},
    {"id": "what-is-chlorophyll", "questions": ["क्लोरोफिल क्या है?", "पत्तियाँ हरी क्यों होती हैं?", "What is chlorophyll?"], "answer": f"{CL} पत्तियों का हरा पदार्थ है। यह धूप को पकड़ता है।", "paragraphIds": ["p003"]}]}

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" role="img"><title>Leaf gas exchange</title><ellipse cx="100" cy="50" rx="50" ry="25" fill="#4a8"/><path d="M10 50h40M150 50h40" stroke="#333" stroke-width="3"/></svg>\n'


def wj(p: Path, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes((json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))  # LF on every system: files are hashed


OPUS_B64 = (
    "T2dnUwACAAAAAAAAAAAF6KfeAAAAAIVC1rcBE09wdXNIZWFkAQE4AcBdAAAAAABPZ2dTAAAAAAAAAAAAAAXop94B"
    "AAAALNg+XwE+T3B1c1RhZ3MNAAAATGF2ZjYwLjE2LjEwMAEAAAAdAAAAZW5jb2Rlcj1MYXZjNjAuMzEuMTAyIGxp"
    "Ym9wdXNPZ2dTAAT4XgAAAAAAAAXop94CAAAA5v35oRoDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA9j//tj//tj/"
    "/tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj//tj/"
    "/tj//g=="
)


def make_opus(path: Path):
    """0.5 s of silence, 24 kHz mono Opus in Ogg (268 bytes). Embedded as bytes so every machine gets identical audio and hashes."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(base64.b64decode(OPUS_B64))


def embeddings(content):
    rnd = random.Random(42)
    vecs = []
    for p in content["paragraphs"]:
        v = [rnd.gauss(0, 1) for _ in range(768)]
        n = math.sqrt(sum(x * x for x in v))
        vecs.append({"paragraphId": p["id"], "vector": [round(x / n, 6) for x in v]})
    return {"schemaVersion": "1.0", "chapterId": CH, "model": "fixture-random-not-a-real-model", "dimensions": 768, "normalized": True, "vectors": vecs}


# A 60 x 80 pale page with a few grey bars, as JPEG bytes, so every machine writes the same pictures.
PAGE_JPG_B64 = (
    "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywt"
    "QFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ0ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09P"
    "T09PT09PT09PT09PT09PT09PT0//wgARCABQADwDAREAAhEBAxEB/8QAGQABAAMBAQAAAAAAAAAAAAAAAAQCAwEG/8QA"
    "FQEBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhADEAAAAfSQAAABFAAJQBgAAaFwUAALHQRQAamoBFAAJBYEUAsSAAAA"
    "AAAAAAAAAD//xAAeEAACAgMBAQEBAAAAAAAAAAACABMDARESECAwQP/aAAgBAQABBQL8ZSZSZSZSZS+Jq2atmrZq2atE"
    "xL3gXgXgXgXgXGMY9gFgFgFgFCvAfGrnVzq51c6uR3z5KTKTKSNhZL+v/8QAFBEBAAAAAAAAAAAAAAAAAAAAYP/aAAgB"
    "AwEBPwEh/8QAFBEBAAAAAAAAAAAAAAAAAAAAYP/aAAgBAgEBPwEh/8QAIRAAAgEDBQADAAAAAAAAAAAAAQAyMzGREBEg"
    "ISIDMED/2gAIAQEABj8C+mkWkWkWkWkeEmTJkyfJ1iMMRhiMMRhiMPQ21uW5bluXrhMMwzDMMw+r60i0i0i7H4yP2f/E"
    "ACIQAAICAQMEAwAAAAAAAAAAAAEA8OER8RAgITBBMUBRcf/aAAgBAQABPyHsxaYtMWmLTFrhACwAsALACwAuR6mOw5zn"
    "O9Pfgb666666665vM9fvhNpm0zaZtM2kRAGD5EbxaYtMWkSAD5PzP//aAAwDAQACAAMAAAAQttttpJJttttNpJJNpJJt"
    "pJJNpJtttttttttttttt/8QAFBEBAAAAAAAAAAAAAAAAAAAAYP/aAAgBAwEBPxAh/8QAGREBAQEBAQEAAAAAAAAAAAAA"
    "ABEhIDBA/9oACAECAQE/EPGIiJxERE9KqrzjGMZxET7f/8QAIxAAAQQCAQQDAQAAAAAAAAAAAAER8fDRIRAgQWFxMDFA"
    "Uf/aAAgBAQABPxD4b6i+ovqL6i+vQoxFGIoxFGIoxH8kb6VGf3zGiNEaI0RofNt9sI/MawRrBGsEawbCdXcnZ/HnojUE"
    "agjUEagjUCEFv2C7xzfUX1F9Q4gx3mTXr9n/2Q=="
)
PAGES = [
    {"n": 1, "label": "11", "title": "पौधे भोजन कैसे बनाते हैं", "mode": "explain"},
    {"n": 2, "label": "12", "title": "पत्तियाँ और हरा पदार्थ", "mode": "explain"},
    {"n": 3, "label": "13", "title": "खुद करके देखिए", "mode": "skip", "reason": "A page left for the student's own notes."},
]
PAGE_OF = {"p001": 1, "p002": 1, "p003": 2, "p004": 2, "p005": 2}


def add_pages(content, out: Path):
    """Golden v3: the same chapter with the book's pages (plan phase 8)."""
    (out / "media").mkdir(parents=True, exist_ok=True)
    content["pages"] = []
    for page in PAGES:
        name = f"media/page-{page['n']:03d}.jpg"
        (out / name).write_bytes(base64.b64decode(PAGE_JPG_B64))
        content["pages"].append({**page, "image": name})
    for p in content["paragraphs"]:
        p["page"] = PAGE_OF[p["id"]]


# Golden v4: v3 plus checked English (plan phase 9). Matched to the class-language items by id.
SIMPLE_EN = {
    "p001.s01": "How plants make their food", "p002.s01": "Plants make food with sunlight, water and a gas from the air.",
    "p002.s02": "This is called photosynthesis.", "p003.s01": "Photosynthesis happens mostly in leaves.",
    "p003.s02": "Leaves have a green substance called chlorophyll. It catches sunlight.",
    "p005.s01": "A leaf takes in carbon dioxide and lets out oxygen.",
}
EN_CONTENT = {
    "pages": [{"n": 1, "title": "How plants make food"}, {"n": 2, "title": "Leaves and the green substance"}, {"n": 3, "title": "Try it yourself"}],
    "figures": [{"id": "leaf-gas-exchange", "alt": "A drawing of gases going into and out of a leaf",
                 "longDescription": "A simple drawing of a green leaf. One arrow goes into the leaf from the left and one comes out on the right. Each arrow has the name of a gas."}],
    "equations": [{"id": "overall-reaction", "spoken": ["Six molecules of carbon dioxide and six of water come together.",
                                                        "With the energy of light they make one glucose molecule and six oxygen molecules."]}],
}
EN_GLOSSARY = {"terms": [
    {"id": "photosynthesis", "definition": "The way plants make their food with the help of sunlight.", "example": "You cook in a kitchen; a plant cooks its food in its leaves."},
    {"id": "chlorophyll", "definition": "The green substance in leaves that catches sunlight.", "example": "It is why a leaf looks green."}]}
EN_STUDY = {
    "summary": {"text": "Plants make food from sunlight, water and a gas. This is photosynthesis. It happens mostly in the leaves, where chlorophyll catches sunlight."},
    "workedExamples": [],
    "flashcards": [{"id": "card-photosynthesis", "front": "Photosynthesis", "back": "A plant making food with sunlight"},
                   {"id": "card-chlorophyll", "front": "Chlorophyll", "back": "The green substance in a leaf that catches sunlight"}],
    "quiz": [
        {"id": "quiz-chlorophyll-role", "stem": "What does the green substance in leaves do?", "hint": "Look for the word 'captures'.",
         "explanation": "The green substance is chlorophyll, and it captures sunlight.",
         "options": [{"id": "a", "text": "It catches sunlight"}, {"id": "b", "text": "It pulls water from the roots", "ifChosen": "Water comes from the roots, but the green substance does not do that. Read the leaf paragraph again."},
                     {"id": "c", "text": "It colours the flower", "ifChosen": "This paragraph says nothing about flowers. See what the green substance catches."}]},
        {"id": "quiz-where-happens", "stem": "Where does photosynthesis mostly happen?", "hint": "Think of the green part.",
         "explanation": "It happens mostly in the leaves.",
         "options": [{"id": "a", "text": "In the roots", "ifChosen": "Roots take in water, but most food is made elsewhere. See the paragraph again."},
                     {"id": "b", "text": "In the leaves"}, {"id": "c", "text": "In the stem", "ifChosen": "The stem holds the plant up. The paragraph says where food is made."}]}],
}
_NODES = {
    "root": ("How plants make food", "", ""), "inputs": ("What is needed", "", ""), "name": ("Its name", "", ""),
    "place": ("Where it happens", "", ""), "green": ("Green substance", "", ""),
    "card-inputs": ("Light, water, gas", "A plant needs three things: sunlight, water and carbon dioxide.", "A plant kept in the sun grows faster."),
    "card-name": ("Photosynthesis", "Making food with the help of sunlight.", "A plant cooks its food in its leaves."),
    "card-place": ("Leaves", "Leaves are the main place where food is made.", "Green leaves turn towards the sun."),
    "card-green": ("Chlorophyll", "The green substance that catches sunlight.", "It gives a leaf its green colour."),
}
EN_MINDMAP = {"nodes": [{"id": k, "label": v[0], **({"definition": v[1], "example": v[2]} if v[1] else {})} for k, v in _NODES.items()]}
EN_QA = {"items": [
    {"id": "what-is-photosynthesis", "questions": ["What is photosynthesis?", "How do plants make their food?", "Explain photosynthesis."],
     "answer": "Photosynthesis is how plants make their food from sunlight, water and carbon dioxide."},
    {"id": "what-is-chlorophyll", "questions": ["What is chlorophyll?", "Why are leaves green?", "Explain chlorophyll."],
     "answer": "Chlorophyll is the green substance in leaves. It catches sunlight."}]}


# The audio lesson (golden-pack-v5): (id, speaker, kind, text, paragraphs, pause in ms).
LESSON = [
    ("t00", "intro", "What you will learn", [
        ("t00.l01", "teacher", "signpost", "Science, chapter 1. How plants make food.", ["p001"], 0),
        ("t00.l02", "student", "example", "I have a puzzle. I never see a plant eat. So where does its food come from?", [], 0),
        ("t00.l03", "teacher", "signpost", "It makes its own. We will find out two things. What a plant needs, and where the food is made.", ["p002", "p003"], 0)], []),
    ("t01", "topic", "What a plant needs", [
        ("t01.l01", "teacher", "signpost", "Topic 1 of 2. What a plant needs.", [], 0),
        ("t01.l02", "student", "wrong_idea", "Plants eat soil. That is why we put them in soil.", [], 0),
        ("t01.l03", "teacher", "question", "Good thinking. Let's test it. What else does a plant get, if you leave it near a window?", ["p002"], 4000),
        ("t01.l04", "teacher", "correction", "Sunlight. A plant makes its food from sunlight, water and a gas called carbon dioxide.", ["p002"], 0),
        ("t01.l05", "student", "recap", "So soil is not the food. Light, water and gas make the food.", ["p002"], 0),
        ("t01.l06", "teacher", "bridge", "Exactly. Now, which part of the plant does the cooking?", [], 0)], [
        ("t01.a01", "teacher", "explain", "Think of a kitchen. Sunlight is the fire. Water and gas are what you cook.", ["p002"], 0),
        ("t01.a02", "student", "recap", "And the plant is the cook.", [], 0)]),
    ("t02", "topic", "Where the food is made", [
        ("t02.l01", "teacher", "signpost", "Topic 2 of 2. Where the food is made.", [], 0),
        ("t02.l02", "teacher", "question", "Which part of a plant is the greenest?", ["p003"], 4000),
        ("t02.l03", "teacher", "answer", "The leaves. They are green because of chlorophyll, and chlorophyll catches sunlight.", ["p003"], 0),
        ("t02.l04", "student", "recap", "So the leaf is the kitchen, and chlorophyll catches the light.", ["p003"], 0)], [
        ("t02.a01", "teacher", "explain", "A leaf is like a small solar panel. Chlorophyll is the green part that takes in the light.", ["p003"], 0)]),
    ("t03", "closing", "Doubts, recap and quiz", [
        ("t03.l01", "teacher", "question", "One quick question. Where does a plant mostly make its food?", ["p003"], 4000),
        ("t03.l02", "teacher", "answer", "In its leaves.", ["p003"], 0)], []),
]


def add_lesson(out: Path):
    def line(ln):
        lid, speaker, kind, text, cites, pause = ln
        file = f"audio/lesson.{lid}.opus"
        make_opus(out / file)
        return {"id": lid, "speaker": speaker, "kind": kind, "text": text, "paragraphIds": cites,
                **({"pauseAfterMs": pause} if pause else {}), "file": file, "durationMs": 500}
    wj(out / "media" / "lesson.json", {
        "schemaVersion": "1.0", "chapterId": CH, "language": "en", "speakers": {"teacher": "Priya Menon", "student": "Ravi"},
        "topics": [{"id": i, "kind": k, "title": t, "lines": [line(x) for x in lines], "again": [line(x) for x in again]}
                   for i, k, t, lines, again in LESSON]})


def add_english(content):
    content["english"] = EN_CONTENT
    for p in content["paragraphs"]:
        for s in p["sentences"]:
            if p["kind"] != "equation":
                s["sourceSimple"] = SIMPLE_EN[s["id"]]


def build(version: int, out: Path):
    if out.exists():
        shutil.rmtree(out)
    content = build_content(version)
    if version >= 3:
        add_pages(content, out)
    glossary, study, mindmap, qa = (json.loads(json.dumps(x)) for x in (GLOSSARY, STUDY, MINDMAP, QA))
    if version >= 4:
        add_english(content)
        glossary["english"], study["english"], mindmap["english"], qa["english"] = EN_GLOSSARY, EN_STUDY, EN_MINDMAP, EN_QA
    wj(out / "content.json", content)
    wj(out / "glossary.json", glossary)
    wj(out / "study.json", study)
    wj(out / "mindmap.json", mindmap)
    wj(out / "qa.json", qa)
    wj(out / "embeddings.json", embeddings(content))
    (out / "media").mkdir(parents=True, exist_ok=True)
    (out / "media" / "leaf-gas-exchange.svg").write_bytes(SVG.encode("utf-8"))
    tracks = []
    for p in content["paragraphs"]:
        for s in p["sentences"]:
            for lvl in ("standard", "simple"):
                f = f"audio/{s['id']}.{lvl}.opus"
                make_opus(out / f)
                tracks.append({"sentenceId": s["id"], "level": lvl, "file": f, "durationMs": 500})
    wj(out / "audio.json", {"schemaVersion": "1.0", "chapterId": CH, "language": "hi", "codec": "opus", "tracks": tracks})
    if version >= 5:
        add_lesson(out)
    files = []
    for p in sorted(out.rglob("*")):
        if p.is_file():
            rel = str(p.relative_to(out)).replace("\\", "/")
            files.append({"path": rel, "sha256": hashlib.sha256(p.read_bytes()).hexdigest(), "bytes": p.stat().st_size,
                          "role": "server" if rel == "embeddings.json" else "client"})
    manifest = {"schemaVersion": "1.0", "chapterId": CH, "version": version, "createdAt": f"2026-12-0{version}T10:00:00Z",
                "title": "How plants make food", "sourceLanguage": "en", "targetLanguage": "hi", "glossaryVersion": 1,
                "contentHash": content_hash(files), "files": files,
                "license": {"name": "Original sample text written for ALP. Not NCERT.", "attribution": "ALP fixture", "redistributable": True},
                "generator": {"pipelineVersion": "fixture-1", "models": ["fixture"]},
                "review": {"status": "approved", "approvedBy": "Fixture Teacher", "approvedAt": f"2026-12-0{version}T09:30:00Z"},
                "changelog": {1: "Initial version.", 2: "Clearer wording of the chlorophyll sentence.", 3: "Now page by page, with the pages of the book.",
                              4: "Can now be read in English too.", 5: "Now with an audio lesson."}[version]}
    wj(out / "manifest.json", manifest)


def zip_dir(src: Path, dst: Path):
    if dst.exists():
        dst.unlink()
    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(src.rglob("*")):
            if p.is_file():
                info = zipfile.ZipInfo(str(p.relative_to(src)).replace("\\", "/"), date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                z.writestr(info, p.read_bytes())


def main():
    build(1, FX / "golden-pack-v1")
    build(2, FX / "golden-pack-v2")
    zip_dir(FX / "golden-pack-v1", FX / "golden-pack-v1.zip")
    zip_dir(FX / "golden-pack-v2", FX / "golden-pack-v2.zip")
    build(3, FX / "golden-pack-v3")
    zip_dir(FX / "golden-pack-v3", FX / "golden-pack-v3.zip")
    build(4, FX / "golden-pack-v4")
    zip_dir(FX / "golden-pack-v4", FX / "golden-pack-v4.zip")
    build(5, FX / "golden-pack-v5")
    zip_dir(FX / "golden-pack-v5", FX / "golden-pack-v5.zip")
    # negative fixture: tampered file, same manifest
    bad = FX / "_tmp_bad"
    shutil.copytree(FX / "golden-pack-v1", bad, dirs_exist_ok=False) if not bad.exists() else None
    c = json.loads((bad / "content.json").read_text(encoding="utf-8"))
    c["paragraphs"][1]["sentences"][0]["standard"] += " (tampered)"
    wj(bad / "content.json", c)
    zip_dir(bad, FX / "invalid-hash-mismatch.zip")
    shutil.rmtree(bad)
    cls = {"classCode": "K7M2QX", "name": "Class 10 Science (Hindi medium)", "subject": "Science", "grade": 10, "language": "hi", "teacherName": "Mrs. Lakshmi", "section": "A",
           "textbooks": [{"id": "science-10", "title": "Science, Class 10", "chapters": [{"number": 1, "title": "How plants make food"}, {"number": 2, "title": "How animals breathe"}]}],
           "chapters": [{"chapterId": CH, "title": "How plants make food", "version": 1, "manifestUrl": f"/packs/{CH}/1/manifest.json",
                         "publishedAt": "2026-12-01T10:00:00Z", "textbookId": "science-10", "number": 1, "clientBytes": sum(f["bytes"] for f in json.loads((FX / 'golden-pack-v1' / 'manifest.json').read_text())["files"] if f["role"] == "client")}]}
    wj(FX / "class-index.example.json", cls)
    events = {"events": [
        {"eventId": "01JEXAMPLE00000000000000AA".replace("J", "H").replace("L", "M"), "type": "chapter_opened", "classCode": "K7M2QX", "learnerId": "a1b2c3d4e5f60718", "occurredAt": "2026-12-06T10:30:00Z", "chapterId": CH, "chapterVersion": 1, "payload": {"readingLevel": "simple"}},
        {"eventId": "01HEXAMPLE00000000000000AB".replace("L", "M"), "type": "quiz_attempted", "classCode": "K7M2QX", "learnerId": "a1b2c3d4e5f60718", "occurredAt": "2026-12-06T10:35:00Z", "chapterId": CH, "chapterVersion": 1, "payload": {"quizId": "quiz-where-happens", "selectedOptionId": "a", "correct": False, "hintsUsed": 1, "timeMs": 14000}},
        {"eventId": "01HEXAMPLE00000000000000AC".replace("L", "M"), "type": "question_escalated", "classCode": "K7M2QX", "learnerId": "a1b2c3d4e5f60718", "occurredAt": "2026-12-06T10:40:00Z", "chapterId": CH, "chapterVersion": 1, "payload": {"questionText": "रात में पौधे क्या करते हैं?", "consent": True, "tutorAnswerShown": True, "paragraphIds": ["p003"]}}]}
    wj(FX / "events.example.json", events)
    ask = {"request": {"classCode": "K7M2QX", "chapterId": CH, "chapterVersion": 1, "question": "क्लोरोफिल क्या है?", "mode": "new_to_this", "readingLevel": "simple", "history": []},
           "response": {"answerId": "01HEXAMPLE00000000000000AD".replace("L", "M"), "grounded": True, "answer": f"{CL} पत्तियों का हरा पदार्थ है। यह धूप को पकड़ता है।", "paragraphIds": ["p003"], "followUps": ["प्रकाश संश्लेषण कहाँ होता है?"], "canEscalate": False},
           "responseNotGrounded": {"answerId": "01HEXAMPLE00000000000000AE".replace("L", "M"), "grounded": False, "answer": "यह बात इस अध्याय में नहीं है। आप यह सवाल शिक्षक को भेज सकते हैं।", "paragraphIds": [], "followUps": [], "canEscalate": True}}
    wj(FX / "tutor.example.json", ask)
    print("fixtures written to", FX)


if __name__ == "__main__":
    main()
