"""Neobvezno: manjša poraba RAM-a s slovarjem omejenim na besedišče prepisov.
Uporabite samo uradni model CLASSLA; torch.load ni za nezaupanja vredne datoteke.
Uteži modela ostanejo nespremenjene.
"""
from pathlib import Path
import argparse,re,torch

parser=argparse.ArgumentParser()
parser.add_argument("original",type=Path)
parser.add_argument("izhod",type=Path)
a=parser.parse_args()
text=' '.join(x.read_text(encoding="utf-8").lower() for x in Path('prepisi').glob('*.txt'))
if not text.strip(): raise SystemExit("V mapi prepisi ni TXT datotek.")
words=set(re.findall(r"[^\W\d_]+(?:[-’'][^\W\d_]+)*",text))|set(re.findall(r"[^\W\d_]+",text))
model=torch.load(a.original,map_location="cpu",weights_only=False,mmap=True)
model["dicts"]=[e for e in model["dicts"] if isinstance(e[0],str) and e[0].lower() in words]
torch.save(model,a.izhod)
