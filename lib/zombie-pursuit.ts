/** জম্বি কোথা থেকে খেলোয়াড়কে অনুসরণ করবে এবং Python-এর পাওয়া পথ কখন গ্রহণ করবে। */
import type { Cell, PathRequest, SearchResult } from "./ai"; // গ্রিডের ঘর, পথের অনুরোধ ও ফলাফলের ডেটার ধরন আনি।
import type { Zombie } from "./simulation"; // একটি জম্বির ডেটায় কী কী থাকে, সেই ধরন আনি।
import { cell } from "./world.ts"; // গেমের x,z অবস্থানকে গ্রিডের [সারি, কলাম]-এ বদলানোর ফাংশন আনি।

export const ZOMBIE_REPLAN_INTERVAL = 0.85; // নতুন পথ চাওয়ার মাঝে কমপক্ষে ০.৮৫ গেম-সেকেন্ড ব্যবধান রাখি।

export type PursuitBatch = { // একসঙ্গে কয়েকটি জম্বির পথ চাওয়ার জন্য যে তথ্য রাখব, তার গঠন।
  agents: Zombie[]; // কোন আসল জম্বিগুলো অনুরোধ করেছিল, তাদের রেফারেন্স রাখি।
  starts: Cell[]; // অনুরোধের সময় প্রতিটি জম্বির শুরুর ঘর মনে রাখি।
  requests: PathRequest[]; // Python-এ পাঠানোর জন্য শুরু ও লক্ষ্যের ঘরগুলো রাখি।
}; // PursuitBatch ডেটার গঠন শেষ।

export function getPursuitStart(zombie: Zombie): Cell { // একটি জম্বির নতুন পথ কোথা থেকে শুরু হবে, তা বের করি।
  const nextWaypoint = zombie.path[zombie.step]; // পুরোনো পথে জম্বির পরের গন্তব্য-ঘরটি নিই।
  if (nextWaypoint) { // পরের ঘর থাকলে সেটিকেই নতুন পথের শুরু ধরি।
    // এতে জম্বি চলমান অংশ শেষ করে নতুন পথে ঘুরতে পারে।
    return [nextWaypoint[0], nextWaypoint[1]]; // [সারি, কলাম] নতুন অ্যারেতে কপি করে ফেরত দিই।
  } // পরের ঘর থাকলে করণীয় অংশ শেষ।
  return cell(zombie.x, zombie.z); // পথ না থাকলে বা শেষ হলে বর্তমান x,z থেকে গ্রিডের ঘর বের করি।
} // শুরুর ঘর বের করার ফাংশন শেষ।

export function createPursuitBatch( // সব জম্বির জন্য খেলোয়াড়কে লক্ষ্য করে পথের অনুরোধ বানাই।
  zombies: Zombie[], // এখনকার জম্বিগুলোর তালিকা ইনপুট নিই।
  playerCell: Cell, // খেলোয়াড়ের গ্রিডের ঘর ইনপুট নিই।
): PursuitBatch { // কাজ শেষে একটি PursuitBatch ফেরত দেব।
  const agents = zombies.slice(); // তালিকার নতুন কপি করি; ভেতরের জম্বি অবজেক্ট একই থাকে।
  const starts = agents.map(getPursuitStart); // প্রতিটি জম্বির শুরুর ঘর বের করে একই ক্রমে রাখি।
  const requests = starts.map<PathRequest>((start) => ({ // প্রতিটি শুরুর ঘরের জন্য একটি অনুরোধ বানাই।
    start: [start[0], start[1]], // শুরুর সারি-কলাম আলাদা অ্যারেতে কপি করি।
    goal: [playerCell[0], playerCell[1]], // খেলোয়াড়ের সারি-কলাম কপি করি; এটিই জম্বির লক্ষ্য।
  })); // অনুরোধের অবজেক্ট ও map-এর কাজ শেষ।
  return { agents, starts, requests }; // জম্বি, শুরুর ঘর ও অনুরোধ একসঙ্গে ফেরত দিই।
} // অনুরোধ বানানোর ফাংশন শেষ।

export function applyPursuitResults( // Python-এর পাওয়া পথগুলো সঠিক জম্বির কাছে বসাই।
  batch: PursuitBatch, // অনুরোধ পাঠানোর সময় রাখা তথ্য নিই।
  currentZombies: Zombie[], // ফল আসার মুহূর্তে থাকা জম্বিদের তালিকা নিই।
  results: SearchResult[], // Python থেকে অনুরোধের ক্রমে পাওয়া ফলগুলো নিই।
): void { // আলাদা মান ফেরত দেব না; গ্রহণযোগ্য ফল দিয়ে জম্বির পথ বদলাব।
  if (results.length !== batch.agents.length) { // প্রতি জম্বির জন্য একটি করে ফল এসেছে কি না দেখি।
    throw new Error("Each zombie must receive exactly one Python search result."); // সংখ্যা না মিললে কোনো পথ বদলানোর আগেই ত্রুটি জানাই।
  } // ফলের সংখ্যা যাচাই শেষ।

  batch.agents.forEach((zombie, index) => { // অনুরোধ করা প্রতিটি জম্বি ও তালিকায় তার অবস্থান নিই।
    // মারা যাওয়া বা অন্য ঢেউয়ের জম্বিকে পুরোনো ফল দেওয়া যাবে না।
    if (!currentZombies.includes(zombie)) return; // এই নির্দিষ্ট জম্বিটি আর তালিকায় না থাকলে শুধু এটিকে বাদ দিই।

    const currentStart = getPursuitStart(zombie); // জম্বির এখনকার পথ-শুরুর ঘরটি আবার বের করি।
    const requestedStart = batch.starts[index]; // অনুরোধের সময় রাখা শুরুর ঘরটি নিই।
    if ( // জম্বি অনুরোধের শুরুর ঘর পেরিয়ে গেছে কি না দেখি।
      currentStart[0] !== requestedStart[0] || // সারি বদলেছে, অথবা...
      currentStart[1] !== requestedStart[1] // কলাম বদলেছে কি না পরীক্ষা করি।
    ) { // যেকোনো একটি বদলালে এই জম্বির জন্য ফলটি পুরোনো।
      return; // শুধু এই জম্বির পুরোনো ফল বাদ দিই; পরের ব্যাচে নতুন পথ চাওয়া হবে।
    } // পুরোনো ফল যাচাই শেষ।

    zombie.path = results[index].path; // একই ক্রমের ফল থেকে Python-এর পথটি বসাই; ব্যর্থ হলে পথ খালি থাকে।
    zombie.step = 0; // নতুন পথের প্রথম ঘর থেকে চলা শুরু হবে।
  }); // এই জম্বির কাজ শেষ; তালিকায় আরও জম্বি থাকলে তার জন্য কাজটি করি।
} // পথ গ্রহণ করার ফাংশন শেষ।
