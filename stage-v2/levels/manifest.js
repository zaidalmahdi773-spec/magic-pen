'use strict';

// One manifest for levels and campaigns (task 20). To add a level, put its
// data file next to this file and add it to a campaign below. A campaign owns
// its level files, the drawings known at the start, and its own save key.
var MANIFEST = Object.freeze({
  defaultCampaign: 'main',
  campaigns: Object.freeze([
    Object.freeze({
      id: 'main',
      title: 'الحملة الرئيسية',
      files: Object.freeze(['levels/level1.js', 'levels/level2.js']),
      levelIds: Object.freeze([1, 2]),
      starters: Object.freeze(['bridge', 'slash']),
      saveKey: 'magicpen.stageV2.progress.v1',
    }),
    Object.freeze({
      id: 'signature',
      title: 'غرف الميكانيكا المميزة',
      files: Object.freeze(['levels/signature1.js', 'levels/signature2.js', 'levels/signature3.js', 'levels/signature4.js']),
      levelIds: Object.freeze([31, 32, 33, 34]),
      starters: Object.freeze(['bridge', 'slash']),
      saveKey: 'magicpen.stageV2.progress.signature.v1',
    }),
    Object.freeze({
      id: 'example',
      title: 'الغرفة الصغيرة (مثال)',
      files: Object.freeze(['levels/example.js']),
      levelIds: Object.freeze([99]),
      starters: Object.freeze(['bridge', 'slash']),
      saveKey: 'magicpen.stageV2.progress.example.v1',
    }),
    // Demo campaign shell (task 01). Chapters 103-106 are playable (tasks 06-07);
    // chapters 101-102 (task 05) join this list when their files exist, so the
    // campaign never loads a missing file.
    Object.freeze({
      id: 'demo',
      title: 'النسخة التجريبية — وادي الحبر',
      files: Object.freeze(['levels/demo3.js', 'levels/demo4.js', 'levels/demo5.js', 'levels/demo6.js']),
      levelIds: Object.freeze([103, 104, 105, 106]),
      starters: Object.freeze(['bridge']),
      saveKey: 'magicpen.demo.v1',
      specMode: 'demo',
    }),
  ]),
});

function manifestCampaignById(id) {
  for (const campaign of MANIFEST.campaigns) if (campaign.id === id) return campaign;
  return null;
}

// ?campaign= chooses a campaign; ?level=N opens the campaign that owns N;
// otherwise the default campaign is used.
function manifestCampaignFor(search) {
  const query = String(search || '');
  const named = /[?&]campaign=([^&]+)/.exec(query);
  if (named) {
    const found = manifestCampaignById(decodeURIComponent(named[1]));
    if (found) return found;
  }
  const level = /[?&]level=(\d+)/.exec(query);
  if (level) {
    const id = Number(level[1]);
    for (const campaign of MANIFEST.campaigns) {
      if (campaign.levelIds.includes(id)) return campaign;
    }
  }
  return manifestCampaignById(MANIFEST.defaultCampaign) || MANIFEST.campaigns[0];
}

var CAMPAIGN = manifestCampaignFor(typeof location !== 'undefined' ? location.search : '');
var CAMPAIGN_FILES = CAMPAIGN ? CAMPAIGN.files.slice() : [];
var LEVELS = typeof LEVELS !== 'undefined' ? LEVELS : [];

// The browser page loads the campaign's level files from this one manifest.
// The headless test harness reads CAMPAIGN_FILES itself (no document.write).
if (typeof document !== 'undefined' && typeof document.write === 'function') {
  for (const file of CAMPAIGN_FILES) {
    document.write('<script src="' + file + '"><\/script>');
  }
}
