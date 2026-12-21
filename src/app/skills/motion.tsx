import Link from "next/link";
import styles from "./motion.module.css";

const references = [
  ["Magic UI", "Compare React heading effects before building a custom transition.", "https://github.com/magicuidesign/magicui/blob/53fb253d746927af033138e4e8b64a2f1b52151c/LICENSE.md"],
  ["Motion-Primitives", "Compare spring transitions for changing React text while keeping the layout stable.", "https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/LICENCE.md"],
  ["Cult UI", "Study React text layouts and test wrapping with real headlines.", "https://github.com/nolly-studio/cult-ui/blob/d71b1428b811c2779d46ea41b7ef8c9f9c9991c2/LICENSE.md"],
  ["Splitting", "Use word indices for a short stagger when CSS alone cannot target the words.", "https://github.com/shshaw/Splitting/blob/d5a8fd0137e90770ae10d2e0e874a4a101161544/LICENSE.md"],
  ["Lottie Web", "Play a separately licensed vector animation with a static fallback.", "https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/LICENSE.md"],
  ["Anime.js", "Coordinate a timeline across multiple heading elements.", "https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/LICENSE.md"],
  ["Motion Canvas", "Render a narrated typography sequence offline.", "https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/LICENSE"],
  ["Konva", "Position draggable canvas labels with equivalent controls in HTML.", "https://github.com/konvajs/konva/blob/3f6f51f7c3b1a99d0ddfabafe3a9d61b99bce9ce/LICENSE"],
  ["TweenJS", "Sequence captions on an existing CreateJS timeline.", "https://github.com/CreateJS/TweenJS/blob/6df2b9ce7e68d3d824cc490b67cab2bc3204810a/LICENSE.txt"],
  ["gifenc", "Encode a short GIF offline and offer a still image.", "https://github.com/mattdesl/gifenc/blob/27db5b982dba701ca440b55ea36fad3999040973/LICENSE.md"],
  ["Shifty", "Tween numeric properties when a timeline needs custom easing.", "https://github.com/jeremyckahn/shifty/blob/cfef1157a8f9278e7ca4d4e5723c53faad8ed31e/LICENSE-MIT"],
  ["Ola", "Smooth changing counters while keeping the final value readable.", "https://github.com/franciscop/ola/blob/b269059c570405421acfcc55c84b3347cbeb0674/LICENSE"],
] as const;

export function MotionGuide() {
  return (
    <section className="mt-6 rounded-card border border-line/40 p-5" aria-labelledby="motion-guide">
      <h2 id="motion-guide" className="font-heading text-2xl">Text animation</h2>
      <p className={`${styles.sample} my-4 font-heading text-3xl`}>Give words room to land.</p>
      <p className="max-w-2xl text-sm leading-relaxed">
        Try a single 6px rise over 240ms. Keep the entire sentence in HTML and skip the effect for reduced motion.
        Ask your agent for <code>get_skill</code> with ID <code>motion.text</code>.
      </p>
      <details className="mt-3">
        <summary className="cursor-pointer py-3 font-medium">Compare optional motion libraries</summary>
        <p className="text-sm text-muted">These links point to MIT license snapshots. Tact does not load these libraries.
          Check the version and asset rights before use. <Link href="/licenses" className="link-underline">Review notices</Link></p>
        <ul className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {references.map(([name, use, url]) => (
            <li key={name}><a className="link-underline font-medium" href={url}>{name}</a> · {use}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
