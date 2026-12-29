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
  assert.deepEqual(accentTokens("invalid",true),accentTokens(DEFAULT_ACCENT,true));
});
