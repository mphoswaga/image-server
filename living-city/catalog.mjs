export const ITEMS=Object.freeze([
 {id:'sun-visor',slot:'head',name:'Sun visor',description:'A sunny cap for every adventure.',cost:15,style:'visor',color:'#ffbf54'},
 {id:'moon-visor',slot:'head',name:'Midnight visor',description:'The evening-blue edition.',cost:20,style:'visor',color:'#769eea',palette:['#d8eaff','#94b7ff','#4b76d0','#294a9a']},
 {id:'trail-band',slot:'head',name:'Trail headband',description:'A soft teal band with a small stitched badge.',cost:18,style:'band',color:'#34b69b'},
 {id:'little-crown',slot:'head',name:'Little crown',description:'A golden crown with velvet lining.',cost:45,style:'crown',color:'#efba4d'},
 {id:'round-glasses',slot:'eyes',name:'Round glasses',description:'Fitted frames shaped for each companion.',cost:25,style:'round',color:'#334567'},
 {id:'ocean-glasses',slot:'eyes',name:'Ocean frames',description:'Ocean-blue frames with a clear lens.',cost:25,style:'round',color:'#499eb1',palette:['#18556c','#85d8e2']},
 {id:'pilot-goggles',slot:'eyes',name:'Pilot goggles',description:'Amber adventure goggles sized to each eye.',cost:35,style:'goggles',color:'#ce7d37',palette:['#6e4426','#f2bc64']},
 {id:'starlight-glasses',slot:'eyes',name:'Starlight frames',description:'Violet, angular frames with gold accents.',cost:40,style:'angular',color:'#7856be',palette:['#513d95','#d4b5f3']},
 {id:'cosy-scarf',slot:'neck',name:'Cosy scarf',description:'A soft, colourful wrap for cool evenings.',cost:30,style:'scarf',color:'#cf507b'},
 {id:'forest-scarf',slot:'neck',name:'Forest scarf',description:'A leafy green scarf with woven fringe.',cost:30,style:'scarf',color:'#3c9b78',palette:['#bbecb7','#6dbf8b','#3b9b75','#226e59','#184f40']},
 {id:'gentle-bow',slot:'neck',name:'Velvet bow tie',description:'A plum velvet bow for celebrations.',cost:22,style:'bow',color:'#9d4b9d'},
 {id:'trail-bandana',slot:'neck',name:'Trail bandana',description:'A blue triangular kerchief with gold stitching.',cost:24,style:'bandana',color:'#5684d0'},
 {id:'achievement-medal',slot:'neck',name:'Star medal',description:'A gold pendant on a woven ribbon.',cost:50,style:'medal',color:'#e4ad38'},
 {id:'adventure-bag',slot:'back',name:'Adventure bag',description:'A little backpack for the next mission.',cost:40,style:'pack',color:'#287b72'},
 {id:'berry-bag',slot:'back',name:'Berry backpack',description:'A rich berry colour with a golden zipper.',cost:40,style:'pack',color:'#a55285',palette:['#efd0e7','#c780b2','#974b86','#572e65']},
 {id:'postie-satchel',slot:'back',name:'Explorer satchel',description:'A compact chestnut travel bag.',cost:30,style:'satchel',color:'#ae7841',palette:['#ffe0ac','#e5ac6e','#a76c35','#70431f']},
 {id:'rocket-pack',slot:'back',name:'Rocket pack',description:'A toy silver rocket backpack for space missions.',cost:60,style:'rocket',color:'#8c9dc5'}
]);
export const ACCESSORIES=Object.freeze(Object.fromEntries(ITEMS.map(i=>[i.id,i])));
export const HOME_TIERS=Object.freeze([
 {id:'apartment',name:'Apartment',cost:180,description:'A bright city apartment with a balcony and communal gardens.',color:'#d6c9b6',roof:'#5c8789'},
 {id:'villa',name:'Villa',cost:650,description:'A private two-storey villa with a garden and generous living space.',color:'#f1dfc5',roof:'#a97454'},
 {id:'mansion',name:'Mansion',cost:1500,description:'An extraordinary estate with a pool, landscaped gardens and a private drive.',color:'#f4e6cf',roof:'#526d79'}
]);
export const HOME_PLOTS=Object.freeze([
 {id:'willow-1',tier:'apartment',color:'#d6c9b6',roof:'#5c8789',name:'Willow Residence',district:'Willow Lane',x:160,y:155},
 {id:'willow-2',tier:'apartment',color:'#d7d9c5',roof:'#72818b',name:'Sunbeam Residence',district:'Willow Lane',x:340,y:155},
 {id:'willow-3',tier:'villa',color:'#f1dfc5',roof:'#a97454',name:'Maple Villa',district:'Garden Quarter',x:520,y:155},
 {id:'harbour-1',tier:'villa',color:'#d9e1d8',roof:'#547d83',name:'Harbour Villa',district:'Garden Quarter',x:160,y:405},
 {id:'harbour-2',tier:'mansion',color:'#f4e6cf',roof:'#526d79',name:'Grand Garden Estate',district:'Estate District',x:340,y:405},
 {id:'harbour-3',tier:'mansion',color:'#e5cfc3',roof:'#807277',name:'The Cloud Estate',district:'Estate District',x:520,y:405}
]);
export const MARKET_CITIES=Object.freeze([{id:'hcmc',name:'Ho Chi Minh City'},{id:'nyc',name:'New York'},{id:'capetown',name:'Cape Town'},{id:'riyadh',name:'Riyadh'},{id:'london',name:'London'}]);
export const cityHomeId=(city,id)=>city==='hcmc'?id:city+':'+id;
const homes=MARKET_CITIES.flatMap(city=>HOME_PLOTS.map(p=>{const t=HOME_TIERS.find(t=>t.id===p.tier);return{...t,...p,id:cityHomeId(city.id,p.id),plot:p.id,city:city.id,kind:'home',tierLabel:t.name,cost:t.cost}}));
export const VEHICLE_TIERS=Object.freeze([
 {id:'city-bike',kind:'vehicle',tier:'bicycle',name:'City Bicycle',cost:90,description:'Pedal through the neighbourhood and park beside local shops.',color:'#78bca8',roof:'#e4ead6',body:'bicycle'},
 {id:'city-scooter',kind:'vehicle',tier:'scooter',name:'Metro Scooter',cost:250,description:'A stylish electric scooter for faster journeys around town.',color:'#e2b366',roof:'#f5e1a8',body:'scooter'},
 {id:'city-car',kind:'vehicle',tier:'car',name:'Grand Touring Car',cost:600,description:'A premium electric touring car with comfortable city travel.',color:'#547caa',roof:'#c3d9e8',body:'sport'},
 {id:'city-yacht',kind:'vehicle',tier:'boat',name:'Marina Yacht',cost:1250,domain:'water',description:'Cruise the waterfront. From Riyadh, set sail in Cape Town.'},
 {id:'city-helicopter',kind:'vehicle',tier:'helicopter',name:'Skyview Helicopter',cost:2000,domain:'air',description:'Lift off from the helipad for a sightseeing flight above the city.'},
 {id:'city-plane',kind:'vehicle',tier:'plane',name:'Horizon Jet',cost:3000,domain:'air',description:'Take the runway for a private flight over the skyline and back.'}
]);
export const PAINTS=Object.freeze({
 coral:'#ed5348',gold:'#ffad12',jade:'#0fb88f',ocean:'#2480f2',
 violet:'#904ede',rose:'#f04395',midnight:'#2e3b5c',pearl:'#f1eedd'
});
const defaults={'city-bike':'jade','city-scooter':'gold','city-car':'ocean','city-yacht':'coral','city-helicopter':'violet','city-plane':'midnight','mint-runabout':'jade','sunshine-buggy':'gold','blue-roadster':'ocean','berry-van':'rose'};
export const paintFor=(asset,paint=asset.paint)=>typeof paint==='string'&&Object.hasOwn(PAINTS,paint)?paint:defaults[asset.id]||'gold';
const legacy=[
 {id:'mint-runabout',name:'Mint Runabout',cost:45,color:'#3ca995',roof:'#a3dcce',body:'compact'},
 {id:'sunshine-buggy',name:'Sunshine Buggy',cost:60,color:'#e9a32b',roof:'#ffd975',body:'buggy'},
 {id:'blue-roadster',name:'Blue Roadster',cost:85,color:'#527acb',roof:'#b6d1fa',body:'sport'},
 {id:'berry-van',name:'Berry Camper',cost:100,color:'#ae699b',roof:'#e9c7e0',body:'van'}
].map(a=>({...a,kind:'vehicle',tier:'car',legacy:true,description:'Previously acquired collection vehicle.'}));
export const CITY_ASSETS=Object.freeze([...homes,...VEHICLE_TIERS,...legacy]);
