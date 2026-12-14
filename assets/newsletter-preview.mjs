import {blogTemplate,blogTemplateDefaults,normalizeBlogLayout,renderBlogPost,storyParagraphs} from './blog-layout.mjs';

export const newsletterExample=Object.freeze({
 title:'A moment to begin again',
 body:'This is sample newsletter copy. Use a saved draft to preview your own article without publishing it.',
 blog_layout:blogTemplateDefaults('story')
});

// Only branded, built-in artwork is allowed here. Private uploads, embeds, links
// and recipient data never become part of this unsent preview.
export function newsletterPreview(post){
 const original=normalizeBlogLayout(post.blog_layout);
 const template=blogTemplate(original?.template);
 const layout={
  font:original?.font??'classic',color:original?.color??'navy',theme:'paper',
  blocks:original?.blocks.filter(b=>['heading','quote','paragraph'].includes(b.type))??[],
  ...(template?.art&&original.templateCover&&!original.hero?{template:template.id,templateCover:true}:{})
 };
 const text=[post.title,...storyParagraphs(post.body),...layout.blocks.map(b=>b.text)].filter(Boolean).join('\n\n');
 return {subject:String(post.title??'').replace(/\s+/g,' ').trim(),
  html:renderBlogPost({...post,blog_layout:layout},{email:true,newsletter:true}),text};
}
