import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export const AiInfluencerWorkflowArticle: React.FC = () => {
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      const pct = Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100));
      setScrollProgress(pct);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="relative">
      {/* Subtle 2px top reading progress bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 h-[3px] bg-[#D4F636] z-50 transition-transform duration-100 origin-left"
        style={{ width: "100%", transform: `scaleX(${scrollProgress / 100})` }}
      />

      {/* Main Essay Column */}
      <div className="pt-4 space-y-10 text-slate-800 text-base sm:text-[17px] leading-[1.75]">
          <p className="text-lg sm:text-xl text-slate-950 font-medium leading-relaxed first-letter:text-5xl first-letter:font-black first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-[0.9] first-letter:text-slate-950">
            People keep asking if AI influencers are real money or just the next dropshipping-style
            course scam. I&apos;ve been running this as a business for about two years now: building
            the personas, growing the accounts, running the funnels and the chats. So here&apos;s
            how it actually works, without the hype.
          </p>

          {/* PART 1 */}
          <section id="part-1" className="space-y-5 pt-4 border-t border-slate-200/80 scroll-mt-24">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
              Part 1
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight text-balance">
              Is it real?
            </h2>

            <p>
              Yes. It works if you treat it like a content job with an AI production layer. The ads
              make it look like you generate a pretty face and wait for subscriptions.
            </p>

            <p>
              The setup is straightforward. You build a fictional persona, grow an audience on free
              platforms (X, Instagram, TikTok, Reddit), and move the most engaged people onto a paid
              subscription page. Almost all of that market sits on the platform that openly allows
              fully synthetic creators, which is mainly Fanvue. Plenty of other sites ban fully AI
              personas, or only allow AI that looks like the verified human behind the account. If
              you build on a site that only &ldquo;tolerates&rdquo; AI, one policy change can wipe
              the page.
            </p>

            <p>
              Don&apos;t send traffic from social or ads straight onto the paid page. Use a simple
              landing page (one button, a deep link, a separate link per source). Ads often start at
              about $20 a day, US only, then go landing page to Instagram or Telegram to the paid
              page.
            </p>
          </section>

          {/* PART 2 */}
          <section className="space-y-8 pt-6 border-t border-slate-200/80">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
                Part 2
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight mt-1 text-balance">
                The actual workflow
              </h2>
            </div>

            {/* Step 1 */}
            <div id="step-1" className="space-y-4 scroll-mt-24">
              <h3 className="text-xl font-extrabold text-slate-950 tracking-tight">
                Step 1: Pick the niche and the angle before you generate a single image.
              </h3>
              <p>
                Write a one-page character sheet: name, age range, location vibe, interests, how
                they talk, and what they would never post. Give them a specific aesthetic or a voice
                people can relate to or argue with.
              </p>
            </div>

            {/* Step 2 */}
            <div id="step-2" className="space-y-5 pt-4 border-t border-slate-200/60 scroll-mt-24">
              <h3 className="text-xl font-extrabold text-slate-950 tracking-tight">
                Step 2: Lock the face, then decide if you need a LoRA.
              </h3>
              <p>
                If the jawline drifts between posts, people notice and trust drops.
              </p>
              <p>
                Start with 20 to 30 high-res vertical PNGs, 3:4: 10 face, 6 to 8 upper body, 4 to 6
                full body, 2 from the back. Natural light, almost no makeup, no filters, no mirror
                selfies, nobody else in the frame. You can start without a LoRA.
              </p>
              <p>
                If you want the face to stay locked over hundreds of images, you train a LoRA, a
                small add-on file that learns that face and body. Twenty similar shots are usually
                not enough. Aim for 70 to 100 images, with a planned mix: about 60% large faces, and
                for 100 images roughly 25 close-ups, 35 half-body, 20 from the knees up, and 20 full
                body. Vary backgrounds too, something like 40 indoor, 25 selfie-style, 20 outdoor,
                15 night or random.
              </p>

              {/* Dataset Mix Reference Table (Clean editorial tabular breakdown) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <span className="text-sm font-extrabold text-slate-950">
                    Reference Set vs. Full LoRA Dataset
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    3:4 Vertical PNGs
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
                  <div className="space-y-2">
                    <div className="font-bold text-slate-900">Starter Reference (20–30 images)</div>
                    <ul className="space-y-1.5 text-slate-600 font-mono text-xs tabular-nums">
                      <li className="flex justify-between border-b border-slate-100 pb-1">
                        <span>Face portraits</span>
                        <span className="font-bold text-slate-900">10</span>
                      </li>
                      <li className="flex justify-between border-b border-slate-100 pb-1">
                        <span>Upper body</span>
                        <span className="font-bold text-slate-900">6–8</span>
                      </li>
                      <li className="flex justify-between border-b border-slate-100 pb-1">
                        <span>Full body</span>
                        <span className="font-bold text-slate-900">4–6</span>
                      </li>
                      <li className="flex justify-between">
                        <span>From the back</span>
                        <span className="font-bold text-slate-900">2</span>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-slate-900">100-Image LoRA Framing &amp; Scenes</div>
                    <ul className="space-y-1.5 text-slate-600 font-mono text-xs tabular-nums">
                      <li className="flex justify-between border-b border-slate-100 pb-1">
                        <span>Close-ups / Half / Knees / Full</span>
                        <span className="font-bold text-slate-900">25 / 35 / 20 / 20</span>
                      </li>
                      <li className="flex justify-between border-b border-slate-100 pb-1">
                        <span>Indoor / Selfie / Outdoor / Night</span>
                        <span className="font-bold text-slate-900">40 / 25 / 20 / 15</span>
                      </li>
                      <li className="flex justify-between">
                        <span>Typical training steps</span>
                        <span className="font-bold text-slate-900">~2,250 steps</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <p>
                Every training caption, and later every prompt, starts with a trigger word, usually
                the dataset name. Training often runs around 2,250 steps. The LoRA is maybe 60% of
                the result; the workflow is the other 40%.
              </p>
              <p className="font-semibold text-slate-950">A week on the face is normal.</p>
            </div>

            {/* Step 3 */}
            <div id="step-3" className="space-y-4 pt-4 border-t border-slate-200/60 scroll-mt-24">
              <h3 className="text-xl font-extrabold text-slate-950 tracking-tight">
                Step 3: Build a content system, not one-off posts.
              </h3>
              <p>
                Batch a week in one sitting. Work in stacks: one outfit through several locations,
                then the next outfit. Mix photos, short clips, and candid phone-style shots. The
                messy ones often outperform the studio look. Plan in themes so the persona feels
                like they have a life: a gym week, a trip week, a new hair week.
              </p>
              <p>
                Talking videos beat generic motion clips. Clone a voice (you&apos;ll need the
                commercial plan if this is for business), use a short real recording as a reference,
                and put captions on. Keep the best content off the free platforms so there&apos;s a
                reason to subscribe.
              </p>
            </div>

            {/* Step 4 */}
            <div id="step-4" className="space-y-5 pt-4 border-t border-slate-200/60 scroll-mt-24">
              <h3 className="text-xl font-extrabold text-slate-950 tracking-tight">
                Step 4: Grow on free platforms, and don&apos;t use the same warmup everywhere.
              </h3>
              <p>
                The generic advice (&ldquo;post 1 to 3 times a day&rdquo;) is too soft for at least
                one channel.
              </p>
              <p>
                <strong className="text-slate-950">X is the fastest place to start.</strong> On the
                main account, post 6 to 7 times a day, at least 3 or 4 of them text, and put the
                destination link in the bio from day one, usually a trial offer. Follow 20 to 30
                strong accounts in the niche first so the home feed learns it. Comment on fresh,
                visible posts, no links in replies, starting around 10 to 15 a day.
              </p>
              <p>
                <strong className="text-slate-950">Instagram is slower.</strong> The main account
                needs about 60 days of looking like a normal account before you push volume or put
                the paid link in the bio. A short 7-day warmup is only for extra accounts. Local
                growth can take about three weeks: days 1 to 3 are just profile, follows, and
                stories, then one reel a day, more volume from week 3. Talking-head reels get the
                most reach.
              </p>
              <p>
                <strong className="text-slate-950">Reddit works if you treat it like a conversation.</strong>{" "}
                Don&apos;t post for about four days. Just read and browse, then build comment karma.
                A common path is Reddit conversation, then Telegram or Snapchat, then the paid page.
                A working range you&apos;ll hear is about 20 to 30 paying subs per 1,000
                conversations. Read every sub&apos;s rules. Plenty ban AI or require a label.
              </p>
              <p className="font-semibold text-slate-950">None of this is passive work.</p>
            </div>

            {/* Step 5 */}
            <div id="step-5" className="space-y-4 pt-4 border-t border-slate-200/60 scroll-mt-24">
              <h3 className="text-xl font-extrabold text-slate-950 tracking-tight">
                Step 5: Move people to one destination. The money is in the chat.
              </h3>
              <p>
                Send everyone to one place: the landing page, a Telegram channel you own, or a bot,
                then the paid page. Keep a trial or promo offer up so a card is on file, and label
                the account as AI where the platform requires it (on Fanvue, that includes chat).
                The monthly sub gets people in. Most of the revenue is usually in the DMs.
              </p>
              <p>
                The chat runs in five phases, from a greeting and some rapport, to a real
                back-and-forth, then the more personal and more physical turns. Higher prices usually
                come from feeling close, not from going explicit in message two. Then you can run a
                five-step series: a short free teaser to camera, then each step raises the stakes,
                and the best part comes last. One rule that surprised me: keep paid videos timeless.
                No time of day or weather, not in the picture, the caption, or the voiceover.
              </p>
            </div>
          </section>

          {/* PART 3 */}
          <section id="part-3" className="space-y-4 pt-6 border-t border-slate-200/80 scroll-mt-24">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
              Part 3
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight text-balance">
              The mistakes that kill most attempts
            </h2>
            <ul className="list-disc pl-6 space-y-3 text-slate-800">
              <li>
                Quitting at week 4. The first one to two months look slow, same as any new account.
              </li>
              <li>
                Training on a real person&apos;s face you don&apos;t have the right to use.
                Platforms ban it, and it&apos;s illegal in a growing number of places.
              </li>
              <li>
                Hiding that it&apos;s AI where the platform requires a label.
              </li>
              <li>
                Sending ads or social traffic straight to the paid page, or putting the paid link on
                an Instagram main that&apos;s still in warmup.
              </li>
              <li>
                Training a LoRA on 15 similar selfies and wondering why the jaw moves.
              </li>
              <li>
                Spending money on anything before you&apos;ve even made a consistent face, or asked
                a basic question.
              </li>
            </ul>
          </section>

          {/* PART 4 + TL;DR */}
          <section id="part-4" className="space-y-6 pt-6 border-t border-slate-200/80 scroll-mt-24">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
              Part 4
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight text-balance">
              If you want to go further
            </h2>

            <p>
              I packed the actual workflow into this post so it can stand on its own. There&apos;s
              a lot more behind every step: the exact settings, the character and dataset
              templates, the voice and video stack, and how the funnels and chats really flow. Way
              too much for one post—so we turned the entire workflow into the step-by-step{" "}
              <strong className="text-slate-950">AI &amp; Virtual Influencers</strong> track right
              here on <strong className="text-slate-950">Skill2Bills</strong>, where you can learn
              and practice every piece in order.
            </p>

            <div>
              <Link
                to="/programmes/ai-virtual-influencers"
                className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-950 underline decoration-2 decoration-[#84cc16] underline-offset-4 hover:text-black transition-colors"
              >
                <span>Start the AI &amp; Virtual Influencers Track on Skill2Bills</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Clean TL;DR Callout (Hairline border, no thick left bar) */}
            <div className="bg-stone-950 text-white rounded-2xl p-6 sm:p-8 border border-stone-800 space-y-2">
              <div className="text-xs font-bold uppercase tracking-widest text-[#D4F636]">
                TL;DR
              </div>
              <p className="text-base sm:text-lg font-medium leading-relaxed text-stone-100">
                This is a real business, and a daily content job with an AI production layer. Pick a
                niche, lock the face, post every day for a couple of months, send traffic to one
                page on a platform that actually supports AI creators, and don&apos;t expect it to
                be passive.
              </p>
            </div>
          </section>
      </div>
    </div>
  );
};
