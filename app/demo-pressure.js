/* Deterministic *illustrative* drive pressure. The caller supplies signed
   rod-to-barrel velocity, not world motion, target position or scrub speed. */
(() => {
 'use strict';
 window.DemoPressure = Object.freeze({
  pair(velocity,base,swing,speed){
   const u=Number.isFinite(velocity)?Math.tanh(velocity/speed):0, d=swing*u;
   return {cap:base+d,rod:base-d,velocity:Number.isFinite(velocity)?velocity:0};
  }
 });
})();