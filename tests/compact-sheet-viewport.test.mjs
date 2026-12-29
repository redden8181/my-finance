import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compactSheetKeyboardInset } from '../src/utils/compactSheetViewport.ts';

test('closed keyboard always pins compact sheet to the bottom even with a smaller iOS visual viewport',()=>{
 assert.equal(compactSheetKeyboardInset(844,810,0,false),0);
 assert.equal(compactSheetKeyboardInset(844,550,30,false),0);
 assert.equal(compactSheetKeyboardInset(844,810,0,true),0);
});
test('an actual keyboard lifts just the sheet, correctly accounting for visual offset and resized layouts',()=>{
 assert.equal(compactSheetKeyboardInset(844,510,20,true),314);
 assert.equal(compactSheetKeyboardInset(510,510,0,true),0);
 assert.equal(compactSheetKeyboardInset(844,844,-20,true),0);
 assert.equal(compactSheetKeyboardInset(844,NaN,0,true),0);
});
