"""Priprava zbirk besede in stavki iz štirih slovenskih prepisov."""
import argparse
import json
from pathlib import Path
import unicodedata
import classla

root=Path(__file__).resolve().parent
def read(p): return json.loads((root/p).read_text(encoding="utf-8"))
def save(p, data): (root/p).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def clean(t): return unicodedata.normalize("NFC", t or "").strip().casefold()

p=argparse.ArgumentParser()
p.add_argument("--models", default=str(root/".classla-models"))
p.add_argument("--pos-model", help="Neobvezna pot do enakega POS modela z zmanjšanim slovarjem")
p.add_argument("--download",action="store_true")
a=p.parse_args()
if a.download:
    classla.download("sl",dir=a.models,type="standard")
nlp=classla.Pipeline("sl",dir=a.models,type="standard",processors="tokenize,pos,lemma",use_gpu=False,**({"pos_model_path":a.pos_model} if a.pos_model else {}))
stop=set(read("viri/stop_besede.json"))
all_words=[]; all_sentences=[]
for v in read("viri/videi.json"):
    vid=v["video_id"]
    text=(root/"prepisi"/f"{vid}.txt").read_text(encoding="utf-8").strip()
    doc=nlp(text)
    stem={"video_id":vid,"tip_teksta":v["vrsta"],"vir":v["vir"]}
    for sentence_id,s in enumerate(doc.sentences,1):
        words=[w for w in s.words if w.upos!="PUNCT" and any(c.isalnum() for c in w.text)]
        if not words: continue
        all_sentences.append(dict(stem,sentence_id=sentence_id,besedilo=s.text,stevilo_besed=len(words)))
        for i,w in enumerate(s.words,1):
            word,lemma=clean(w.text),clean(w.lemma)
            if w.upos in ("PUNCT","NUM","SYM","X") or not lemma or not any(c.isalpha() for c in word): continue
            if word in stop or lemma in stop: continue
            all_words.append(dict(stem,sentence_id=sentence_id,token_id=i,beseda=word,lema=lemma,del_govora=w.upos))
    print(vid,sum(w["video_id"]==vid for w in all_words),sum(s["video_id"]==vid for s in all_sentences),flush=True)
save("podatki/besede.json",all_words)
save("podatki/stavki.json",all_sentences)
