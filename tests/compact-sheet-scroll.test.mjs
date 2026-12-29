import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canScrollInDirection } from '../src/utils/compactSheetScroll.ts';

test('compact sheets cannot chain scroll gestures past content boundaries',()=>{
 assert.equal(canScrollInDirection(0,300,600,-10),false);
 assert.equal(canScrollInDirection(0,300,600,10),true);
 assert.equal(canScrollInDirection(300,300,600,10),false);
 assert.equal(canScrollInDirection(300,300,600,-10),true);
 assert.equal(canScrollInDirection(0,300,300,10),false);
 assert.equal(canScrollInDirection(0,300,300,-10),false);
 assert.equal(canScrollInDirection(100,300,600,0),false);
});
