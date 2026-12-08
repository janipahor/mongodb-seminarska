# Vsebinski arhiv slovenskih videoposnetkov

Seminarska naloga iz MongoDB. Štirje posnetki prikazujejo lokalni odnos do okolja: vrtno biotsko raznovrstnost, obnovo gozda, ponovno uporabo in gorsko dediščino.

## Datoteke

- `Opis_videoposnetkov.docx`: viri, opisi in licence.
- `Porocilo_MongoDB.docx`: metode, rezultati, primerjava posnetkov in rezultati iskanja.
- `prepisi/`: slovenski samodejni prepisi in podnapisi v oblikah TXT, SRT in CSV.
- `podatki/besede.json` in `podatki/stavki.json`: podatki za uvoz.
- `poizvedbe/seminar.js`: uvoz JSON, agregacije, shranjevanje in poizvedbe za iskanje.
- `rezultati/`: izvoz zbirk `videoposnetki` in `analize` ter celotni rezultati poizvedb.
- `obdelaj.py`: priprava zbirk s CLASSLA.

## Ponovi analizo v MongoDB Atlas

Analizo smo najprej preverili lokalno, nato pa 8. decembra 2026 uspešno izvedli v MongoDB Atlasu: 1.900 besed, 188 stavkov, 4 videoposnetki in 4 analize. Priloženi datoteki `rezultati/videoposnetki.json` in `rezultati/analize.json` sta neposredna izvoza iz Atlasa z orodjem `mongoexport`. Datoteka `rezultati/izpisi.json` vsebuje izpise poizvedb iz istega zagona v Atlasu.

1. V Atlasu odpri **Connect → Shell**. Namesti `mongosh`, izberi uporabnika baze in dovoli samo naslov naprave, s katere se povezuješ.
2. V terminalu odpri mapo repozitorija.
3. Izvedi spodnji ukaz; naslov in ime uporabnika vzemi iz okna Atlas. Geslo vpišeš šele, ko te terminal vpraša, in ga ne shraniš v repozitorij.

```bash
mongosh "mongodb+srv://<NASLOV-CLUSTERJA>/?retryWrites=true&w=majority" \
  --apiVersion 1 --username "<UPORABNIK-BAZE>" --file poizvedbe/seminar.js
```

Skript uporabi bazo `video_arhiv_seminarska`, prebere vhodne JSON-e iz paketne mape, jih uvozi z `insertMany` ter obogati zbirke z `updateOne`. Pri ponovnem zagonu nadomesti zapise štirih seminarskih videoposnetkov (v01–v04). Za ta namen uporabi namensko zbirko podatkov, ne produkcijske baze. Uporabnik baze potrebuje pravico branja in pisanja.

## Priprava podatkov od začetka

Izvirni videi so navedeni v `viri/videi.json`. Za samodejni prepis slovenskega govora smo v Subtitle Edit uporabili **Speech to text**, model `large-v3-turbo` in slovenščino (`sl`).

1. Krajša posnetka (v01 in v02) smo prepisali v celoti. Pri prepisovanju daljših posnetkov v enem kosu je model ponavljal cele vrstice, zato smo zvočni posnetek v03 razrezali na 9, v04 pa na 10 odsekov. Odseki so bili dolgi do dve minuti.
2. Vsak zvočni odsek smo v Subtitle Edit prepisali posebej in dobili ločeno datoteko SRT. Časovnim kodam vsakega odseka smo prišteli njegov začetni čas (0 s, 120 s, 240 s itd.), nato pa vse odseke po vrstnem redu združili v en SRT na videoposnetek.
3. Odstranili smo očitne ponavljajoče se napake prepoznave. Pri v03 smo manjkajoči govor okoli 02:16–03:44 dopolnili iz predhodnega prepisa istega zvoka s Faster-Whisper. Končne datoteke SRT smo z orodjem `seconv` pretvorili v CSV in iz njih pripravili TXT brez časovnih kod.
4. Skript `obdelaj.py` iz TXT s knjižnico CLASSLA določi meje stavkov, besedne vrste in leme ter pripravi vhodna JSON-a za MongoDB.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install classla==2.2.3
python obdelaj.py --download
```

Izvirni material je na voljo pod [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); zasluge so navedene pri vsakem viru. Prepisi in podatkovne izpeljanke so strojno ustvarjene prilagoditve; zvočne in video datoteke niso vključene.

Če računalniku zmanjka pomnilnika, lahko pred analizo omejiš uradni slovar na besedišče teh prepisov, brez spreminjanja uteži:

```bash
python zmanjsaj_slovar.py .classla-models/sl/pos/standard.pt kompaktni-pos.pt
python obdelaj.py --pos-model "$PWD/kompaktni-pos.pt"
```

Po zagonu lahko zbirki izvoziš tudi z MongoDB Database Tools (en ukaz za vsako ime zbirke):

```bash
mongoexport --uri="mongodb+srv://<NASLOV-CLUSTERJA>/" --username="<UPORABNIK-BAZE>" \
  --db=video_arhiv_seminarska --collection=videoposnetki --out=rezultati/videoposnetki.json --jsonArray --pretty
mongoexport --uri="mongodb+srv://<NASLOV-CLUSTERJA>/" --username="<UPORABNIK-BAZE>" \
  --db=video_arhiv_seminarska --collection=analize --out=rezultati/analize.json --jsonArray --pretty
```
