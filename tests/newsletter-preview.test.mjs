import test from 'node:test';
import assert from 'node:assert/strict';
import {newsletterExample,newsletterPreview} from '../assets/newsletter-preview.mjs';

test('unsent sample renders absolute built-in art, with readable text when images are blocked',()=>{
 const p=newsletterPreview(newsletterExample);
 assert.equal(p.subject,newsletterExample.title);
 assert.match(p.html,/src="https:\/\/rootedinyevreh\.com\/rooted_in_purpose_blog_card\.webp"/);
 assert.match(p.text,/sample newsletter copy/);
 assert.match(p.html,/No subscribers have been contacted/);
 assert.doesNotMatch(p.html,/href=/);
});
test('an unsent draft exposes no private or third-party media and does not need publishing',()=>{
 const p=newsletterPreview({title:'<A>\nquiet day',body:'Today is quiet.',blog_layout:{font:'classic',color:'navy',blocks:[{type:'video',url:'https://private.invalid/file.mp4'},{type:'heading',text:'Reflection'}],hero:{index:0}}});
 assert.equal(p.subject,'<A> quiet day');
 assert.doesNotMatch(p.html,/private\.invalid|src=|href=/);
 assert.match(p.html,/&lt;A&gt;/);
 assert.match(p.text,/Today is quiet[\s\S]*Reflection/);
});
