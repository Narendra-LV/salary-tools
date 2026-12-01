import test from "node:test";
import assert from "node:assert/strict";
import { extractRssEntries, matchRelevantPosts } from "../scripts/community-radar.mjs";

test("salary community radar parses RSS and matches India salary & tax questions", () => {
  const xml = `
    <feed>
      <entry>
        <title>15 LPA CTC in-hand salary calculation with EPF?</title>
        <link href="https://www.reddit.com/r/IndiaTax/comments/abc123/example/"/>
        <content>Trying to figure out monthly take-home and New vs Old tax regime.</content>
      </entry>
      <entry>
        <title>Best credit card for airport lounge access?</title>
        <link href="https://www.reddit.com/r/personalfinanceindia/comments/xyz999/cards/"/>
        <content>Looking for travel rewards.</content>
      </entry>
    </feed>
  `;
  const entries = extractRssEntries(xml);
  assert.equal(entries.length, 2);
  const matched = matchRelevantPosts(entries);
  assert.equal(matched.length, 1);
  assert.match(matched[0].suggestedTool, /^https:\/\/salary\.kencha\.pro/);
});
