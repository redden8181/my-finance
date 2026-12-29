import test from "node:test";
import assert from "node:assert/strict";
import { accentTokens, contrast, hexToHsv, hsvToHex, DEFAULT_ACCENT, validHex } from "../src/utils/accent.ts";
test("RGB round trip preserves chosen shades and extremes",()=>{
  for(const color of ["#000000","#ffffff","#ff0000","#00ff00","#0000ff","#d77722","#6a50c7","#808080"])assert.equal(hsvToHex(hexToHsv(color)),color);
});
test("accent and foreground stay readable in both modes",()=>{
  for(const c of ["#000000","#ffffff","#ffff00","#ff0000","#00ff00","#0000ff","#999999","#d97706",DEFAULT_ACCENT])for(const dark of [true,false]){
    const t=accentTokens(c,dark);
    assert.equal(t["--chosen-accent"],c);
    assert.ok(contrast(t["--accent"],t["--surface"])>=4.5);
    assert.ok(contrast(t["--accent"],t["--on-accent"])>=4.5);
    assert.ok(!("--income" in t) && !("--expense" in t));
  }
});
test("invalid saved values fall back rather than inject CSS",()=>{
  assert.equal(validHex("red; background:url(abc)"),false);
  assert.deepEqual(accentTokens("invalid",true),accentTokens(null,true));
});

test("default mode keeps exact legacy colors and untouched semantic tokens",()=>{
 const a=accentTokens(null,false),b=accentTokens(null,true);
 assert.equal(a["--bg"],"#eceee8");assert.equal(a["--accent"],"#a8d900");assert.equal(b["--bg"],"#0b0c10");assert.equal(b["--accent"],"#d3ff4d");
 assert.ok(!("--income" in a)&&!("--expense" in b));
});

test("silk theme picks purple by default and preserves selected colors with safe contrast",async()=>{
 const {silkAccentTokens}=await import("../src/utils/accent.ts");
 for(const dark of [true,false]){
  const def=silkAccentTokens(null,dark);
  assert.equal(def["--chosen-accent"],dark?"#9a84f4":"#7158cb");
  for(const c of ["#000000","#ffffff","#ff0000","#00ff00","#0000ff","#d77722","#7158cb"]){
   const t=silkAccentTokens(c,dark);
   assert.equal(t["--chosen-accent"],c);
   assert.ok(contrast(t["--accent"],t["--surface"])>=4.5);
   assert.ok(contrast(t["--accent"],t["--on-accent"])>=4.5);
   assert.ok(!("--income" in t)&&!("--expense" in t));
   assert.match(t["--silk-hue-shift"],/^-?\d+deg$/);
  }
 }
});
