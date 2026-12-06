export const hull = Object.freeze({length:4, beam:4, height:3, mass:20, moment:32});
export const detents = Object.freeze([3,2,1,.5]);
export const boxMass = Object.freeze({heavy:8,light:4});
export const plug = Object.freeze({mass:4,height:.5,count:2});
export const mounts = Object.freeze({high:0,low:3});
export const rule = Object.freeze({steps:4,draft:2.5,gm:.1,heel:.05,receiveGm:1/8});
export const tanks = Object.freeze({
  narrow:Object.freeze({label:'Narrow tray',serial:'NT-042',length:2,beam:2,bottom:1,depth:1}),
  wide:Object.freeze({label:'Wide tray',serial:'WT-018',length:2,beam:4,bottom:1.25,depth:.5}),
  unread:Object.freeze({label:'Covered level mark',serial:'NT-051',length:2,beam:2,bottom:1,depth:null}),
  empty:Object.freeze({label:'Dry tray',serial:'WT-022',length:2,beam:4,bottom:1.25,depth:0}),
});
