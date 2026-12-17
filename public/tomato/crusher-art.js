// Original Blender renders. A single immutable atlas is decoded once per device.
// No simulation changes, network events, WebGL or runtime 3D rendering.
const CrusherArt = (() => {
  const W = 360, H = 276, COLS = 6, ROWS = 5;
  const faces = Object.freeze({neutral:9, blink:10, wince:11, shock:12,
    rage:13, panic:14, lookL:15, lookR:16, speak:17});
  const parts = [
    {bounds:[246,147,91,92], side:1, upper:false, edgeX:.215, edgeY:.105},
    {bounds:[23,147,91,92], side:-1, upper:false, edgeX:-.215, edgeY:.105},
    {bounds:[31,44,94,93], side:-1, upper:true, edgeX:-.255, edgeY:-.13},
    {bounds:[235,44,94,93], side:1, upper:true, edgeX:.255, edgeY:-.13},
  ];
  function valid(image) {
    return image?.naturalWidth === W * COLS && image.naturalHeight === H * ROWS;
  }
  function tile(c, image, index, x=0, y=0, w=600, h=460) {
    c.drawImage(image, index%COLS*W, Math.floor(index/COLS)*H, W,H,x,y,w,h);
  }
  function prepare(image, canvas, hull) {
    if (!valid(image)) throw new Error("Invalid Crusher atlas");
    const states = Array.from({length:5}, (_,i) => {
      const sprite = canvas(W,H);
      tile(sprite.getContext("2d"), image, i, 0,0,W,H);
      return {sprite, hull:hull(sprite), crusher:image};
    });
    const pieces = parts.map(({bounds:[x,y,w,h], ...part}, i) => {
      const chip = canvas(w,h), n=i+5;
      chip.getContext("2d").drawImage(image,n%COLS*W+x,Math.floor(n/COLS)*H+y,w,h,0,0,w,h);
      return {...part, chip, x:(x+w/2-W/2)/W, y:(y+h/2-H/2)/W,
        widthRatio:w/W, heightRatio:h/W};
    });
    return {states,pieces};
  }
  function chooseFace(t,hp,reaction,gaze=0,speech=0) {
    const age = reaction ? t-reaction.at : Infinity;
    if (age>=0 && age<150) return faces.wince;
    if (age>=0 && age<460 && reaction.break) return faces.shock;
    if (speech>.4 && Math.floor(t/110)%2 === 0) return faces.speak;
    if (hp<=18) return faces.panic;
    if (hp<=40) return faces.rage;
    if (t%3700<115) return faces.blink;
    if(gaze<-.45) return faces.lookL;
    if(gaze>.45) return faces.lookR;
    return faces.neutral;
  }
  function face(c,image,t,hp,reaction,gaze,speech) {
    tile(c,image,chooseFace(t,hp,reaction,gaze,speech));
  }
  function entranceIndex(t) {
    return 18+Math.min(11,Math.max(0,Math.floor((t-9.6)*11/3.1)));
  }
  function entrance(c,image,t,speech=0) {
    const n = entranceIndex(t);
    tile(c,image,n,-300,-230);
    if(n===29 && t>=13) {
      c.save();c.translate(-300,-230);
      face(c,image,t*1000,100,null,.6*Math.sin(t*1.8),speech);
      c.restore();
    }
  }
  return {valid,tile,prepare,chooseFace,face,entranceIndex,entrance,faces};
})();
if (typeof module === "object") module.exports = CrusherArt;
