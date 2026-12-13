# Rooted blog creator: isolated acceptance

The signed-in preview supports long-form copy, typography, themes, ordered blocks, private uploads (20 MiB), lede/banner images, GIF, video, and opt-in audio. The approved author controls publishing explicitly. Existing older preview posts are not retroactively copied to the test reader; publish a fresh test item.

- `/blog/` is a protected test-site view of newly published posts. It is not the public production page and requires Studio sign-in.
- Newsletter preview is rendered only, with video/audio links. No recipient set or send endpoint is enabled. Do not repurpose Supabase authentication mail for broadcasts.
- Before live website publication, approve public media delivery and production permissions. For subscriber delivery, verify purpose-specific active opt-ins, suppression/unsubscribe, proof email, authorized audience and the exact approved content. Recording a website signup as pending is not an opt-in confirmation.
- Acceptance: save and reopen mixed text, photo/GIF/banner, video and audio; refresh and confirm style and uploads persist; publish a fictional draft, verify the test site only, and inspect the email preview. Audio never starts automatically. Do not use third-party media without permission.
