// COPY THIS TO Root.tsx IN A NEW PROJECT AND REPLACE THE CONTENT.
//
// Everything below the imports is THIS VIDEO'S CONTENT and must be rewritten
// every time. The components are the engine; the arrays are the script. A Root
// carried over from the last video is lessons 19, and it has shipped twice.
//
// Two rules that are easy to get wrong here:
//   * composition ids may NOT contain underscores - Remotion throws at
//     registration and names only the first offender (lessons 99)
//   * durationInFrames must match the `dur` the project's place.py declares, or
//     the overlay is composited for longer than the .mov exists. place.py has a
//     guard that fails the build on a mismatch; do not work around it by
//     widening the tolerance.
import React from "react";
import {Composition} from "remotion";
import {FPS, H, W} from "./theme";

// ── the library ────────────────────────────────────────────────────────
// Full-frame SCENES (opaque; referenced from broll.json as ANIM:<id>)
import {Agenda} from "./Agenda";                 // what the video covers, blurred stations
import {PromptTemplate} from "./PromptTemplate"; // a literal prompt, verbatim, to screenshot
import {Contrast} from "./Contrast";             // a two-state argument as accumulation
import {Compound} from "./Compound";             // one thing multiplying turn over turn
import {CacheKeys} from "./CacheKeys";           // two labelled lists, breaks vs safe
import {SubMath} from "./SubMath";               // in / out / what it really burned
import {NoisyInstall} from "./NoisyInstall";     // output flooding a filling context tank
import {LoopV2} from "./LoopV2";                 // a job moving through a mechanism
import {HookShot} from "./HookShot";             // real screen capture in a branded frame

// Full-frame SCENES added on "DeepSeek Harness Setup". Every one of these
// takes its content from props, so they are library, not that video's script.
import {RepoStars} from "./RepoStars";           // a repo header, star count climbing
import {HarnessRing} from "./HarnessRing";       // parts clipping onto a ring round a core
import {Decisions} from "./Decisions";           // one thing happening to two boards, one sealed
import {Resilience} from "./Resilience";         // pull a component out: one rail snaps, one reroutes
import {InstallCommands} from "./InstallCommands"; // a block of shell commands, typed
import {FreePaths} from "./FreePaths";           // lanes racing the same workload to different fates
import {CompareTable} from "./CompareTable";     // a two-column table that scans and resolves
import {Packages} from "./Packages";             // package cards resolving out of a registry
import {DriveLayer} from "./DriveLayer";         // a layer spawning children as processes
import {ProviderList} from "./ProviderList";     // a settings catalogue loading row by row
import {TwoPurchases} from "./TwoPurchases";     // one bundled bill splitting, one half draining

// ADD-ONS (alpha; composited over the picture, never replacing the presenter)
import {StatRows, Ratio, Stack, UsageProof} from "./AddOns";
import {Versus} from "./Versus";                   // two-sided contrast that KEEPS the presenter's face

import {Command} from "./Command";               // a slash command typed into a terminal
import {SectionCard} from "./SectionCard";       // section titles + progress rail
import {Callout} from "./Callout";               // a pull-quote
import {MythCard} from "./MythCard";             // a claim struck through
import {LogoPops} from "./LogoPops";             // named tools arriving beside the presenter
import {LogoDrop} from "./LogoDrop";             // ONE mark, big, in the right margin
import {LogoRow} from "./LogoRow";               // several marks, stacked, one per word
import {CtaAction} from "./CtaAction";           // comment typed / like / subscribe
import {HookCaptions} from "./HookCaptions";     // the burned-in hook caption track

const S = (sec: number) => Math.round(sec * FPS);

// ── THIS VIDEO'S CONTENT - replace all of it ───────────────────────────
// One panel per promise, each holding a real recording of what it promises  - 
// `id` is a file under public/hook cut by cut_hookshots.py, `ar` the aspect it
// MEASURED off that cut. A roadmap of empty boxes is a table of contents, not
// value ("way too underwhelming, it doesn't give off value").
const AGENDA = [
  {id: "agone", label: "First thing"},
  {id: "agtwo", label: "Second thing"},
  {id: "agthree", label: "Third thing"},
];

const PROMPT: [string, string[], number][] = [
  ["1  LABEL", ["a line of the real prompt,", "wrapped to ~36 characters"], 0.9],
];

export const Root: React.FC = () => (
  <>
    {/* full-frame scenes */}
    {/* The slot is the span of its own measured beats - as long as the presenter spends
        naming the sections, not a number picked here. A list scene that ends
        before its last item is spoken is a bug. */}
    <Composition id="agenda" component={Agenda}
      durationInFrames={S(9.0)} fps={FPS} width={W} height={H}
      defaultProps={{items: AGENDA}} />

    {/* Wrap a prompt to ~36 chars per line. In two columns the type is bound by
        column WIDTH, so shorter lines make the font BIGGER: 49 -> 36 characters
        took one from 40px to 50px and filled 64% -> 89% of frame height. */}
    <Composition id="theprompt" component={PromptTemplate}
      durationInFrames={S(14.0)} fps={FPS} width={W} height={H}
      defaultProps={{blocks: PROMPT, title: "THE PROMPT", eyebrow: "Screenshot this"}} />

    {/* EVERY slash command the video names gets one of these, with a keystroke
        cue per character. The presenter's standing rule, not a per-video choice. */}
    <Composition id="cmdclear" component={Command}
      durationInFrames={S(4.0)} fps={FPS} width={W} height={H}
      defaultProps={{cmd: "/clear", note: "resets the whole base"}} />

    {/* add-ons: rows land on the word that introduces them. Give rebeat an
        OVERLAY_SPOKEN entry and let it write the beats - a guessed stagger was
        2.3s early on one list and left three rows off the end of another. */}
    <Composition id="threethings" component={StatRows}
      durationInFrames={S(7.0)} fps={FPS} width={W} height={H}
      defaultProps={{eyebrow: "Only when all three are true",
                     rows: [{figure: "1", label: "First"},
                            {figure: "2", label: "Second"},
                            {figure: "3", label: "Third"}]}} />

    {/* the three CTAs: the ACTION performed, with the presenter's real avatar */}
    <Composition id="ctacomment" component={CtaAction}
      durationInFrames={S(4.6)} fps={FPS} width={W} height={H}
      defaultProps={{kind: "comment"}} />
    <Composition id="ctalike" component={CtaAction}
      durationInFrames={S(3.4)} fps={FPS} width={W} height={H}
      defaultProps={{kind: "like"}} />
    <Composition id="ctasubscribe" component={CtaAction}
      durationInFrames={S(4.2)} fps={FPS} width={W} height={H}
      defaultProps={{kind: "subscribe"}} />

    {/* hook captions. durationInFrames MUST be derived from captions.json, never
        baked - a hardcoded length stopped one video's captions dead at 0:40
        wherever HOOK_END was set (lessons 130). */}
    <Composition id="hookcaps" component={HookCaptions}
      durationInFrames={S(60)} fps={FPS} width={W} height={H} />
    <Composition id="hookcapsprev" component={HookCaptions}
      durationInFrames={S(60)} fps={FPS} width={960} height={540} />
  </>
);
