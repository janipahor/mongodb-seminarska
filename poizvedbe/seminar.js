// Zagon iz korena projekta: mongosh <povezava> --file poizvedbe/seminar.js
// Geslo vnesite na poziv lupine, ne v skript ali repozitorij.
const fs = require('fs');
const seminar = db.getSiblingDB('video_arhiv_seminarska');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const izhod = (p, obj) => fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
const videi = read('viri/videi.json').map(v => ({...v, datum: new Date(v.datum + 'T00:00:00Z')}));
const ids = videi.map(v => v.video_id);
const besede = read('podatki/besede.json');
const stavki = read('podatki/stavki.json');
if (videi.length !== 4 || ids.some(id => !besede.some(b => b.video_id === id) || !stavki.some(s => s.video_id === id))) throw Error('Manjkajo vhodni podatki.');
// Da ponovni zagon ne ustvarja dvojnikov. Druge baze in drugi video_id ostanejo nedotaknjeni.
for (const name of ['videoposnetki', 'besede', 'stavki', 'analize']) seminar[name].deleteMany({video_id: {$in: ids}});
seminar.videoposnetki.insertMany(videi);
seminar.besede.insertMany(besede);
seminar.stavki.insertMany(stavki);
seminar.videoposnetki.createIndex({video_id:1},{unique:true});
seminar.besede.createIndex({video_id:1,lema:1});
seminar.stavki.createIndex({video_id:1,sentence_id:1});
seminar.analize.createIndex({video_id:1},{unique:true});
const vsebinske = ['NOUN','PROPN','VERB','ADJ','ADV'];
const filter = {$match:{video_id:{$in:ids},del_govora:{$in:vsebinske}}};
const prestej = {$group:{_id:{video_id:'$video_id',lema:'$lema'},n:{$sum:1}}};
const podvojitev = {$project:{_id:0,video_id:'$_id.video_id',lema:'$_id.lema',n:1}};
const top10 = seminar.besede.aggregate([
 filter,prestej,podvojitev,{$sort:{video_id:1,n:-1,lema:1}},
 {$group:{_id:'$video_id',top:{$push:{lema:'$lema',n:'$n'}}}},
 {$project:{_id:0,video_id:'$_id',top:{$slice:['$top',10]}}},{$sort:{video_id:1}}
]).toArray();
const N = seminar.videoposnetki.countDocuments({video_id:{$in:ids}});
// TF = n / vse zadržane vsebinske besede v posnetku; IDF = ln(N/df).
const tfidf = seminar.besede.aggregate([
 filter,prestej,podvojitev,
 {$setWindowFields:{partitionBy:'$video_id',output:{total:{$sum:'$n'}}}},
 {$setWindowFields:{partitionBy:'$lema',output:{df:{$count:{}}}}},
 {$set:{tf:{$divide:['$n','$total']},idf:{$ln:{$divide:[N,'$df']}}}},
 {$set:{ocena:{$multiply:['$tf','$idf']}}},
 {$sort:{video_id:1,ocena:-1,lema:1}},
 {$group:{_id:'$video_id',top:{$push:{beseda:'$lema',n:'$n',df:'$df',tf:'$tf',idf:'$idf',ocena:'$ocena'}}}},
 {$project:{_id:0,video_id:'$_id',top:{$slice:['$top',10]}}},{$sort:{video_id:1}}
]).toArray();
const pos = seminar.besede.aggregate([
 {$match:{video_id:{$in:ids}}},{$group:{_id:{video_id:'$video_id',vrsta:'$del_govora'},n:{$sum:1}}},
 {$project:{_id:0,video_id:'$_id.video_id',vrsta:'$_id.vrsta',n:1}},{$sort:{video_id:1,n:-1,vrsta:1}}
]).toArray();
const dolzine = seminar.stavki.aggregate([
 {$match:{video_id:{$in:ids}}},{$group:{_id:{video_id:'$video_id',tip:'$tip_teksta'},stavkov:{$sum:1},min:{$min:'$stevilo_besed'},max:{$max:'$stevilo_besed'},povprecje:{$avg:'$stevilo_besed'}}},
 {$project:{_id:0,video_id:'$_id.video_id',vrsta:'$_id.tip',stavkov:1,min:1,max:1,povprecje:1}},{$sort:{video_id:1}}
]).toArray();
const poVrsti = seminar.stavki.aggregate([
 {$match:{video_id:{$in:ids}}},{$group:{_id:'$tip_teksta',stavkov:{$sum:1},povprecje:{$avg:'$stevilo_besed'}}},{$sort:{_id:1}}
]).toArray();
const korpus = seminar.besede.aggregate([
 filter,{$group:{_id:'$lema',n:{$sum:1},videi:{$addToSet:'$video_id'}}},
 {$set:{df:{$size:'$videi'}}},{$sort:{n:-1,_id:1}},
 {$facet:{vsi:[{$limit:10}],vVsakem:[{$match:{df:N}},{$limit:10}],
   samoEden:[{$match:{df:1}},{$group:{_id:{$arrayElemAt:['$videi',0]},leme:{$push:{lema:'$_id',n:'$n'}}}},{$project:{leme:{$slice:['$leme',10]}}},{$sort:{_id:1}}]}}
]).toArray()[0];
const teme = read('viri/teme.json');
for (const item of tfidf) {
 const v = item.video_id, razlaga = teme[v];
 if (!razlaga) throw Error('Ni ročno utemeljene teme za ' + v);
 const zapis={video_id:v,metoda:'TF-IDF',kljucne_besede:item.top,teme:razlaga.teme,utemeljitev:razlaga.utemeljitev};
 seminar.analize.updateOne({video_id:v},{$set:zapis},{upsert:true});
 const z=seminar.videoposnetki.updateOne({video_id:v},{$set:{kljucne_besede:item.top.map(x=>x.beseda),teme:zapis.teme}});
 if(z.matchedCount!==1) throw Error('Posodobitev videoposnetka ni uspela: '+v);
}
const pari = seminar.videoposnetki.aggregate([
 {$match:{video_id:{$in:ids}}},{$lookup:{from:'videoposnetki',let:{id:'$video_id'},pipeline:[
  {$match:{video_id:{$in:ids},$expr:{$gt:['$video_id','$$id']}}}
 ],as:'ostali'}},{$unwind:'$ostali'},
 {$project:{_id:0,a:'$video_id',b:'$ostali.video_id',
  skupneKljucne:{$setIntersection:['$kljucne_besede','$ostali.kljucne_besede']},
  skupneTeme:{$setIntersection:['$teme','$ostali.teme']}}},
 {$set:{n:{$size:'$skupneKljucne'}}},{$sort:{n:-1,a:1,b:1}}
]).toArray();
const besedisce = seminar.besede.aggregate([
 filter,{$group:{_id:'$video_id',leme:{$addToSet:'$lema'}}},
 {$group:{_id:null,v:{$push:'$$ROOT'}}},{$project:{_id:0,a:'$v',b:'$v'}},
 {$unwind:'$a'},{$unwind:'$b'},{$match:{$expr:{$lt:['$a._id','$b._id']}}},
 {$project:{a:'$a._id',b:'$b._id',skupaj:{$size:{$setIntersection:['$a.leme','$b.leme']}},
  unija:{$size:{$setUnion:['$a.leme','$b.leme']}}}},
 {$set:{jaccard:{$divide:['$skupaj','$unija']}}},{$sort:{jaccard:-1,a:1,b:1}}
]).toArray();
const seznam = { _id:0, video_id:1, naslov:1, teme:1 };
const osnovni = seminar.videoposnetki.find({video_id:{$in:ids}},{_id:0}).sort({video_id:1}).toArray();
const tema1 = 'varstvo okolja';
const tema2 = 'ponovna uporaba';
const izbraneLeme = [...new Set([tfidf[0].top[0].beseda,tfidf[2].top[0].beseda])];
const referencni = osnovni.find(x=>x.video_id==='v04');
const iskanje = {
  Q1_tema:{kriterij:tema1,zadetki:seminar.videoposnetki.find({video_id:{$in:ids},teme:tema1},seznam).sort({video_id:1}).toArray()},
  Q2_ena_od_besed:{kriterij:izbraneLeme,zadetki:seminar.videoposnetki.find({video_id:{$in:ids},kljucne_besede:{$in:izbraneLeme}},seznam).sort({video_id:1}).toArray()},
  Q3_skupne:{kriterij:referencni.video_id,zadetki:seminar.videoposnetki.aggregate([
    {$match:{video_id:{$in:ids.filter(x=>x!==referencni.video_id)}}},
    {$project:{_id:0,video_id:1,naslov:1,skupne:{$setIntersection:['$kljucne_besede',referencni.kljucne_besede]}}},
    {$match:{'skupne.0':{$exists:true}}},{$sort:{video_id:1}}
  ]).toArray()},
  Q4_tema_obdobje:{kriterij:{tema:tema1,od:'2020-01-01',do:'2020-12-31'},zadetki:seminar.videoposnetki.find({video_id:{$in:ids},teme:tema1,datum:{$gte:new Date('2020-01-01'),$lt:new Date('2021-01-01')}},seznam).sort({datum:1,video_id:1}).toArray()},
  Q5_vrsta_tema:{kriterij:{vrsta:'dokumentarni video',tema:tema2},zadetki:seminar.videoposnetki.find({video_id:{$in:ids},vrsta:'dokumentarni video',teme:tema2},seznam).sort({video_id:1}).toArray()}
};
const vse = ['besede','stavki','analize','videoposnetki'];
const stevilo=Object.fromEntries(vse.map(k=>[k,seminar[k].countDocuments({video_id:{$in:ids}})]));
if(stevilo.besede!==besede.length||stevilo.stavki!==stavki.length||stevilo.analize!==4||stevilo.videoposnetki!==4||pari.length!==6||besedisce.length!==6) throw Error('Neusklajeno število zapisov ali parov');
izhod('rezultati/videoposnetki.json',osnovni);
izhod('rezultati/analize.json',seminar.analize.find({video_id:{$in:ids}},{_id:0}).sort({video_id:1}).toArray());
izhod('rezultati/izpisi.json',{stevilo,top10,tfidf,pos,dolzine,poVrsti,korpus,pari,besedisce,iskanje});
printjson(stevilo);
