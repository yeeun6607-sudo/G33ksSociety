import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MotionEcho} from '../src/horse/echo.js';
test('capture once, alternate rigid references, bound archive, interrupt release, restore idle',()=>{
 const m=new MotionEcho(),a={},b={},video={},rect={x:1,y:2,w:3,h:4};
 assert.equal(m.hit(a,video,rect,0),true);
 assert.equal(m.frames[0].image,video);
 for(let i=1;i<30;i++) m.hit(i%2?b:a,null,rect,i*100,10);
 assert.equal(m.frames.length,10); assert.equal(m.current.image,b);
 m.idle(3000,2000); assert.equal(m.opacity(4000),.5);
 m.hit(a,null,rect,4000); assert.equal(m.release,null);
 m.advance(16000,true,2000); assert.ok(m.release);
 m.advance(18000,true,2000); assert.equal(m.current,null); assert.equal(m.frames.length,0);
 assert.equal(m.hit(a,video,rect,19000),true);
});
