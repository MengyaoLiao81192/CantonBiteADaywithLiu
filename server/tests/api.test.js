import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../index.js';

/**
 * Create a valid 16-bit mono PCM WAV buffer with configurable duration & amplitude.
 */
function createTestWavBuffer({ durationMs = 900, sampleRate = 16000, amplitude = 0.25 } = {}) {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * amplitude;
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2);
  }
  return buf;
}

describe('Canton Bite Game Backend API', () => {
  let server;
  let baseUrl;
  const capturedLogs = [];

  before(async () => {
    const app = createApp({
      logger: (line) => capturedLogs.push(line),
    });
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /api/game/health returns healthy status and logs X-Player-Id', async () => {
    const resp = await fetch(`${baseUrl}/api/game/health`, {
      headers: { 'X-Player-Id': 'LIU-TEST99' },
    });
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get('x-player-id'), 'LIU-TEST99');
    const json = await resp.json();
    assert.equal(json.ok, true);
    assert.equal(json.stateless, true);
    assert.equal(json.player_id, 'LIU-TEST99');
    assert.ok(capturedLogs.some((l) => l.includes('player=LIU-TEST99')));
  });

  it('GET /api/game/chapters matches V2 contract with 12 NPCs, Host Family intro, Encore credits, 15 achievements, 3 chapters, 35 cards, 12 rounds', async () => {
    const resp = await fetch(`${baseUrl}/api/game/chapters`);
    assert.equal(resp.status, 200);
    const data = await resp.json();

    assert.equal(data.game_title_zh, '揾食广东：刘看山的一天');
    assert.equal(data.game_title_en, 'Canton Bite: A Day with Liu');

    // 12 Guangdong-HK-Macao NPCs (including 3 new Morning Tea guests!)
    assert.ok(Array.isArray(data.npcs), 'npcs should be an array');
    assert.equal(data.npcs.length, 12);
    assert.deepEqual(
      data.npcs.map((n) => n.npc_id),
      [
        'npc_mama', 'npc_grandpa_herb', 'npc_sz_student', 'npc_uncle_bing',
        'npc_auntie_fang', 'npc_bro_ming', 'npc_auntie_dou', 'npc_uncle_hai',
        'npc_granny_xia', 'npc_hk_office', 'npc_macao_jia', 'npc_cousin_hao',
      ]
    );
    for (const npc of data.npcs) {
      for (const field of ['name_zh', 'name_en', 'role_zh', 'role_en', 'bio_zh', 'bio_en', 'catchphrase_zh', 'catchphrase_en', 'chapter_id']) {
        assert.ok(typeof npc[field] === 'string' && npc[field].length > 0, `Missing ${field} on ${npc.npc_id}`);
      }
      assert.ok(Array.isArray(npc.tags_zh) && npc.tags_zh.length > 0);
      assert.ok(Array.isArray(npc.tags_en) && npc.tags_en.length > 0);
      assert.equal(npc.portrait_url, `/game-assets/sprites/npc/${npc.npc_id}.png`);
      const expectedElder =
        npc.npc_id === 'npc_grandpa_herb' ||
        npc.npc_id === 'npc_uncle_bing' ||
        npc.npc_id === 'npc_granny_xia';
      assert.equal(npc.is_elder, expectedElder, `Unexpected is_elder for ${npc.npc_id}`);
    }

    // Host Family 3-panel intro
    assert.ok(Array.isArray(data.host_family_intro) && data.host_family_intro.length >= 3);
    assert.deepEqual(
      data.host_family_intro.map((p) => p.speaker_id),
      ['npc_mama', 'liu_unsure', 'npc_player', 'liu_proud']
    );
    for (const panel of data.host_family_intro) {
      assert.ok(panel.speaker_name_zh && panel.speaker_name_en && panel.portrait_url && panel.text_zh && panel.text_en);
    }

    // Encore credits
    assert.ok(Array.isArray(data.encore_credits) && data.encore_credits.length >= 6);
    for (const line of data.encore_credits) {
      assert.ok(line.text_zh && line.text_en);
    }

    // 15 hidden achievements
    assert.equal(data.achievements.length, 15);
    const achIds = data.achievements.map((a) => a.achievement_id);
    assert.deepEqual(achIds, [
      'ACH_01', 'ACH_02', 'ACH_03', 'ACH_04',
      'ACH_05', 'ACH_06', 'ACH_07', 'ACH_08',
      'ACH_09', 'ACH_10', 'ACH_11', 'ACH_12',
      'ACH_13', 'ACH_14', 'ACH_15',
    ]);
    assert.equal(data.achievements[2].title_zh, '猛火炼茶师');
    assert.equal(data.achievements[4].title_zh, '把脉神医助手');
    assert.equal(data.achievements[8].title_zh, '预算精算师');
    assert.equal(data.achievements[9].title_zh, '回头客达人');
    assert.equal(data.achievements[10].title_zh, '日落守铺人');
    assert.equal(data.achievements[11].title_zh, '空耳大满贯');
    assert.equal(data.achievements[12].title_zh, '一滴不洒大师');
    assert.equal(data.achievements[13].title_zh, '早午晚铁胃王');
    assert.equal(data.achievements[14].title_zh, '老广百晓生');
    for (const ach of data.achievements) {
      for (const field of ['title_zh', 'title_en', 'desc_zh', 'desc_en', 'comment_zh', 'comment_en', 'icon']) {
        assert.ok(typeof ach[field] === 'string' && ach[field].length > 0, `Missing ${field} on ${ach.achievement_id}`);
      }
    }

    // 3 chapters
    assert.equal(data.chapters.length, 3);
    assert.deepEqual(
      data.chapters.map((c) => [c.chapter_id, c.time_label]),
      [
        ['ch1_dimsum', '08:00'],
        ['ch2_market', '12:30'],
        ['ch3_herbal', '15:30'],
      ]
    );

    const allCardIds = [];
    for (const ch of data.chapters) {
      const expectedCardCount =
        ch.chapter_id === 'ch2_market' ? 22 : ch.chapter_id === 'ch1_dimsum' ? 8 : 12;
      const expectedRoundCount = ch.chapter_id === 'ch1_dimsum' ? 6 : 3;
      assert.equal(ch.cards.length, expectedCardCount, `${ch.chapter_id} should have ${expectedCardCount} cards`);
      assert.equal(ch.rounds.length, expectedRoundCount, `${ch.chapter_id} should have ${expectedRoundCount} rounds`);
      assert.ok(ch.intro_dialogue && ch.intro_dialogue.speaker_id && ch.intro_dialogue.portrait_url && ch.intro_dialogue.text_zh && ch.intro_dialogue.text_en);

      const chCardIds = new Set();
      for (const card of ch.cards) {
        allCardIds.push(card.card_id);
        chCardIds.add(card.card_id);

        const isExtendedCodexCard =
          /^C1_0[6-8]$/.test(card.card_id) ||
          /^C2_(0[6-9]|1[0-7])$/.test(card.card_id) ||
          /^C3_(0[6-9]|10)$/.test(card.card_id);
        const isDishOrConceptCard =
          /^C2_(1[89]|2[0-2])$/.test(card.card_id) || /^C3_1[12]$/.test(card.card_id);
        if (isExtendedCodexCard) {
          assert.equal(card.audio_url, `/game-assets/audio/cards/card_${card.card_id}.m4a`);
          assert.match(card.icon_url, /^\/game-assets\/sprites\/items\/item_[A-Za-z0-9_]+\.png$/);
          assert.ok(card.media_clip && card.media_clip.video_url === `/game-assets/video/clips/clip_${card.card_id}.mp4`);
          assert.ok(card.word_yue && card.jyutping && card.meaning_en);
          assert.ok(card.zhihu_lore_zh && card.zhihu_lore_en);
          continue;
        }
        if (isDishOrConceptCard) {
          assert.match(card.audio_url, /^\/game-assets\/audio\/voicebank\/npc_[a-z_]+\/card_[A-Z0-9_]+\.mp3$/);
          assert.match(card.icon_url, /^\/game-assets\/sprites\/items\/(item|dish)_[A-Za-z0-9_]+\.png(\?v=\d+)?$/);
          assert.ok(card.media_clip && card.media_clip.video_url === `/game-assets/video/clips/clip_${card.card_id}.mp4`);
          assert.ok(card.word_yue && card.jyutping && card.meaning_en);
          assert.ok(card.zhihu_lore_zh && card.zhihu_lore_en);
          continue;
        }

        assert.match(
          card.audio_url,
          new RegExp(`^/game-assets/audio/voicebank/npc_[a-z_]+/card_${card.card_id}\\.mp3$`)
        );
        assert.equal(card.icon_url, `/game-assets/sprites/items/item_${card.card_id}.png`);
        assert.ok(card.word_yue && card.jyutping && card.meaning_en);
        assert.ok(card.zhihu_lore_zh && card.zhihu_lore_en);
        assert.ok(Array.isArray(card.zhihu_links) && card.zhihu_links.length >= 1);
        for (const link of card.zhihu_links) {
          assert.ok(link.title && link.url.startsWith('https://www.zhihu.com/'));
        }
        assert.ok(card.bridge_jump_url.includes(`card=${card.card_id}`));
        assert.ok(card.bridge_seed_text.length >= 20);

        for (const t of ['tier1', 'tier2', 'tier3']) {
          const rx = card.reactions[t];
          assert.ok(rx, `Missing reactions.${t} on ${card.card_id}`);
          assert.ok(rx.liu_reply_yue && rx.liu_reply_en && rx.recognized_sample);
          if (t === 'tier3') {
            assert.ok(typeof rx.misheard_joke === 'string' && rx.misheard_joke.length > 0);
          }
        }
      }

      if (ch.chapter_id === 'ch1_dimsum') {
        assert.ok(Array.isArray(ch.interactive_objects) && ch.interactive_objects.length === 5);
        assert.deepEqual(
          ch.interactive_objects.map((o) => o.object_id),
          ['obj_dough', 'obj_bun', 'obj_teapot', 'npc_uncle_bing', 'obj_window']
        );
        assert.equal(ch.rounds[1].target_card_id, 'C1_03');
        assert.equal(ch.rounds[1].object_id, 'obj_bun');
        assert.ok(Array.isArray(ch.eavesdrop_words) && ch.eavesdrop_words.length >= 3);
        for (const round of ch.rounds) {
          assert.equal(round.timer_sec, 35);
          assert.ok(
            ['npc_uncle_bing', 'npc_granny_xia', 'npc_hk_office', 'npc_macao_jia'].includes(round.npc_id),
            `Unexpected ch1_dimsum round npc_id: ${round.npc_id}`
          );
          assert.ok(round.mandarin_peek && round.pinyin_peek && round.request_audio_url);
          assert.equal(typeof round.requires_knock_bonus, 'boolean');
        }
      } else if (ch.chapter_id === 'ch2_market') {
        assert.equal(ch.budget, 50);
        assert.equal(ch.soup_goal_zh, '青红萝卜玉米猪骨汤（猪骨 + 玉米胡萝卜）');
        assert.equal(ch.soup_goal_en, 'Cantonese Pork Bone, Corn & Carrot Soup (Budget ¥50)');
        assert.equal(ch.bonus_dish_zh, '省钱加菜：番茄炒蛋（番茄+鸡蛋）');
        assert.equal(ch.bonus_dish_en, 'Bonus Dish: Tomato & Scrambled Eggs');
        assert.equal(ch.bonus_dish_cost, 12);
        assert.deepEqual(
          ch.interactive_objects.map((o) => o.object_id),
          ['obj_pricetag', 'obj_scallion']
        );
        assert.equal(ch.rounds[0].npc_id, 'npc_bro_ming');
        assert.equal(ch.rounds[0].stall_bg_url, '/game-assets/sprites/bg/bg_ch2_meat.jpg');
        assert.equal(ch.rounds[0].base_price, 36);
        assert.equal(ch.rounds[0].target_price, 22);
        assert.equal(ch.rounds[0].hidden_price, false);
        assert.equal(ch.rounds[0].target_card_id, 'C2_01');
        assert.equal(ch.rounds[0].bargain_card_id, 'C2_03');

        assert.equal(ch.rounds[1].npc_id, 'npc_auntie_fang');
        assert.equal(ch.rounds[1].stall_bg_url, '/game-assets/sprites/bg/bg_ch2_veg.jpg');
        assert.equal(ch.rounds[1].base_price, 24);
        assert.equal(ch.rounds[1].target_price, 14);
        assert.equal(ch.rounds[1].hidden_price, true);
        assert.equal(ch.rounds[1].target_card_id, 'C2_02');

        assert.equal(ch.rounds[2].npc_id, 'npc_auntie_fang');
        assert.equal(ch.rounds[2].stall_bg_url, '/game-assets/sprites/bg/bg_ch2_veg.jpg');
        assert.equal(ch.rounds[2].base_price, 8);
        assert.equal(ch.rounds[2].target_price, 0);
        assert.equal(ch.rounds[2].hidden_price, false);
        assert.equal(ch.rounds[2].target_card_id, 'C2_05');
      } else if (ch.chapter_id === 'ch3_herbal') {
        assert.equal(ch.show_herbal_study_cards, false);
        assert.deepEqual(
          ch.interactive_objects.map((o) => o.object_id),
          ['obj_pot']
        );
        assert.ok(
          ch.story_dialogue.some((line) => line.text_zh.includes('澳门官也街')),
          'ch3_herbal story_dialogue should include Macao cultural easter egg'
        );
        assert.deepEqual(ch.lighting_stages, [
          '/game-assets/sprites/bg/bg_ch3_afternoon.jpg',
          '/game-assets/sprites/bg/bg_ch3_sunset.jpg',
          '/game-assets/sprites/bg/bg_ch3_dusk.jpg',
        ]);
        assert.deepEqual(ch.lighting_labels_zh, [
          '15:30 午后暖光',
          '17:15 夕阳金橘',
          '18:30 日落暮色',
        ]);
        assert.equal(ch.rounds[0].npc_id, 'npc_grandpa_herb');
        assert.equal(ch.rounds[0].target_card_id, 'C3_01');
        assert.equal(ch.rounds[1].npc_id, 'npc_sz_student');
        assert.equal(ch.rounds[1].target_card_id, 'C3_03');
        assert.equal(ch.rounds[2].npc_id, 'npc_grandpa_herb');
        assert.equal(ch.rounds[2].target_card_id, 'C3_05');
      }

      for (const round of ch.rounds) {
        assert.ok(round.round_id && round.customer_sprite);
        assert.ok(round.customer_name_zh && round.customer_name_en);
        assert.ok(round.customer_line_zh && round.customer_line_en);
        assert.ok(chCardIds.has(round.target_card_id), `Round ${round.round_id} references unknown card`);
        if (ch.chapter_id === 'ch3_herbal') {
          assert.ok(round.symptom_zh && round.symptom_en);
        }
      }
    }

    assert.equal(allCardIds.length, 42);
  });

  it('POST /api/game/evaluate-voice handles mock_tier 1, 2, 3 deterministically', async () => {
    for (const [tier, expectedState, expectedRescue] of [
      [1, 'liu_success', false],
      [2, 'liu_unsure', false],
      [3, 'liu_panic', true],
    ]) {
      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Player-Id': 'LIU-MOCK01',
        },
        body: JSON.stringify({
          chapter_id: 'ch1_dimsum',
          round_id: 'R1_01',
          target_card_id: 'C1_01',
          mock_tier: tier,
        }),
      });
      assert.equal(resp.status, 200);
      const res = await resp.json();
      assert.equal(res.tier, tier);
      assert.equal(res.mode, 'mock_tier');
      assert.equal(res.liu_state, expectedState);
      assert.equal(res.needs_rescue, expectedRescue);
      assert.deepEqual(res.rescue_keywords, ['唔好', '等阵']);
      assert.equal(res.mandarin_trap, false);
      assert.equal(res.is_sweet_talk, false);
      if (tier === 1) {
        assert.ok(res.score >= 85);
        assert.equal(res.misheard_joke, null);
      } else if (tier === 2) {
        assert.ok(res.score >= 50 && res.score <= 84);
      } else {
        assert.ok(res.score < 50);
        assert.ok(res.misheard_joke && res.misheard_joke.includes('下饺子'));
      }
    }
  });

  it('POST /api/game/evaluate-voice auto-resolves target_card_id from round_id and rejects unknown cards', async () => {
    const okResp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter_id: 'ch2_market',
        round_id: 'R2_03',
        mock_tier: 1,
      }),
    });
    assert.equal(okResp.status, 200);
    const okJson = await okResp.json();
    assert.equal(okJson.recognized_text, '搭条葱');

    const badResp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_card_id: 'C9_99', mock_tier: 1 }),
    });
    assert.equal(badResp.status, 400);
  });

  it('POST /api/game/evaluate-voice scores spoken_text strictly (Cantonese T1, near-miss T2, Mandarin trap T3)', async () => {
    const cases = [
      // Cantonese native & Jyutping -> T1
      { card: 'C1_01', text: '虾饺', expectedTier: 1 },
      { card: 'C1_01', text: 'haa1 gaau2', expectedTier: 1 },
      { card: 'C1_05', text: '唔该', expectedTier: 1 },
      { card: 'C1_06', text: '艇仔粥', expectedTier: 1 },
      { card: 'C1_07', text: '肠粉', expectedTier: 1 },
      { card: 'C1_08', text: '马蹄糕', expectedTier: 1 },
      { card: 'C2_01', text: '老板', expectedTier: 1 },
      { card: 'C2_01', text: '老细', expectedTier: 1 },
      { card: 'C2_01', text: '靓女', expectedTier: 1 },
      { card: 'C2_03', text: '平啲啦', expectedTier: 1 },
      { card: 'C2_03', text: 'peng4 di1 laa1', expectedTier: 1 },
      { card: 'C3_05', text: '细火', expectedTier: 1 },
      // Near-misses -> T2
      { card: 'C1_01', text: '哈交', expectedTier: 2 },
      { card: 'C1_03', text: '茶烧包', expectedTier: 2 },
      { card: 'C2_01', text: '令女', expectedTier: 2 },
      // Mandarin-only traps & unrelated -> T3!
      { card: 'C1_01', text: '下饺子', expectedTier: 3 },
      { card: 'C1_05', text: '谢谢', expectedTier: 3 },
      { card: 'C2_01', text: '帅哥', expectedTier: 3 },
      { card: 'C2_02', text: '多少钱', expectedTier: 3 },
      { card: 'C2_03', text: '便宜点', expectedTier: 3 },
      { card: 'C3_05', text: '小火', expectedTier: 3 },
      { card: 'C3_01', text: '今天天气很好', expectedTier: 3 },
    ];

    for (const c of cases) {
      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_card_id: c.card, spoken_text: c.text }),
      });
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(
        json.tier,
        c.expectedTier,
        `Expected tier ${c.expectedTier} for card ${c.card} with "${c.text}", got tier ${json.tier} (score ${json.score})`
      );
      assert.equal(json.mode, 'spoken_text');
    }

    // Rescue keyword check
    const rescueResp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_card_id: 'C1_01', spoken_text: '唔好啊', is_rescue: true }),
    });
    assert.equal(rescueResp.status, 200);
    const rescueJson = await rescueResp.json();
    assert.equal(rescueJson.rescue_success, true);
    assert.equal(rescueJson.tier, 1);
  });

  it('POST /api/game/evaluate-voice handles multipart audio_file in offline_demo mode (including C3_05 loud volcano)', async () => {
    // 1. Healthy moderate WAV audio -> offline_demo, valid duration/RMS
    const normalWav = createTestWavBuffer({ durationMs: 900, amplitude: 0.18 });
    const form1 = new FormData();
    form1.append('chapter_id', 'ch1_dimsum');
    form1.append('round_id', 'R1_01');
    form1.append('target_card_id', 'C1_01');
    form1.append('audio_file', new Blob([normalWav], { type: 'audio/wav' }), 'clip.wav');

    const resp1 = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      headers: { 'X-Player-Id': 'LIU-AUDIO1' },
      body: form1,
    });
    assert.equal(resp1.status, 200);
    const json1 = await resp1.json();
    assert.equal(json1.mode, 'offline_demo');
    assert.equal(json1.mandarin_trap, false);
    assert.equal(json1.is_sweet_talk, false);
    assert.ok([1, 2].includes(json1.tier));
    assert.ok(json1.audio_stats.durationMs >= 800);
    assert.ok(json1.audio_stats.rms > 0.05);

    // 2. Shouting loudly on C3_05 (细火) -> triggers Tier 3 volcano!
    const loudWav = createTestWavBuffer({ durationMs: 900, amplitude: 0.9 });
    const form2 = new FormData();
    form2.append('target_card_id', 'C3_05');
    form2.append('audio_file', new Blob([loudWav], { type: 'audio/wav' }), 'shout.wav');

    const resp2 = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      body: form2,
    });
    assert.equal(resp2.status, 200);
    const json2 = await resp2.json();
    assert.equal(json2.mode, 'offline_demo');
    assert.equal(json2.tier, 3);
    assert.equal(json2.needs_rescue, true);

    // 3. Silent clip -> triggers Tier 3 cleanly (never 500)
    const silentWav = createTestWavBuffer({ durationMs: 500, amplitude: 0.0 });
    const form3 = new FormData();
    form3.append('target_card_id', 'C2_01');
    form3.append('audio_file', new Blob([silentWav], { type: 'audio/wav' }), 'silent.wav');

    const resp3 = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      body: form3,
    });
    assert.equal(resp3.status, 200);
    const json3 = await resp3.json();
    assert.equal(json3.mode, 'offline_demo');
    assert.equal(json3.tier, 3);
  });

  it('POST /api/game/evaluate-voice uses live OpenAI-compatible LLM when configured and falls back cleanly on error', async () => {
    let mockStatus = 200;
    const mockLlmServer = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        if (mockStatus !== 200) {
          res.writeHead(mockStatus, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'upstream fail' }));
          return;
        }
        const parsedReq = JSON.parse(body);
        assert.ok(parsedReq.messages[1].content.some((p) => p.type === 'input_audio'));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    score: 33,
                    tier: 3,
                    recognized_text: '下饺子',
                    recognized_jyutping: 'haa6 gaau2 zi2',
                    misheard_joke: '听成下饺子，满锅滚水！',
                    liu_reply_yue: '你喊下饺子？！',
                    liu_reply_en: 'You said boil dumplings?!',
                  }),
                },
              },
            ],
          })
        );
      });
    });

    await new Promise((resolve) => mockLlmServer.listen(0, '127.0.0.1', resolve));
    const llmPort = mockLlmServer.address().port;

    const prevKey = process.env.VOICE_LLM_API_KEY;
    const prevUrl = process.env.VOICE_LLM_BASE_URL;
    process.env.VOICE_LLM_API_KEY = 'test-key-only';
    process.env.VOICE_LLM_BASE_URL = `http://127.0.0.1:${llmPort}/v1`;

    try {
      const wav = createTestWavBuffer({ durationMs: 700, amplitude: 0.2 });
      const form = new FormData();
      form.append('target_card_id', 'C1_01');
      form.append('audio_file', new Blob([wav], { type: 'audio/wav' }), 'test.wav');

      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, { method: 'POST', body: form });
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(json.mode, 'live_llm');
      assert.equal(json.tier, 3);
      assert.equal(json.score, 33);
      assert.equal(json.recognized_text, '下饺子');

      // Now simulate upstream 500 -> should gracefully fall back to offline_demo
      mockStatus = 500;
      const form2 = new FormData();
      form2.append('target_card_id', 'C1_01');
      form2.append('audio_file', new Blob([wav], { type: 'audio/wav' }), 'test2.wav');

      const resp2 = await fetch(`${baseUrl}/api/game/evaluate-voice`, { method: 'POST', body: form2 });
      assert.equal(resp2.status, 200);
      const json2 = await resp2.json();
      assert.equal(json2.mode, 'offline_demo');

      // V2 PRIORITY ORDER CHECK:
      // 1. Live Audio LLM MUST run BEFORE spoken_text when real voice API key is configured!
      mockStatus = 200;
      const formPriority = new FormData();
      formPriority.append('target_card_id', 'C1_01');
      formPriority.append('spoken_text', '虾饺'); // Would score T1 if spoken_text ran first!
      formPriority.append('audio_file', new Blob([wav], { type: 'audio/wav' }), 'priority.wav');

      const respPriority = await fetch(`${baseUrl}/api/game/evaluate-voice`, { method: 'POST', body: formPriority });
      assert.equal(respPriority.status, 200);
      const jsonPriority = await respPriority.json();
      assert.equal(jsonPriority.mode, 'live_llm', 'Live Audio LLM must take priority over spoken_text');
      assert.equal(jsonPriority.tier, 3);
      assert.equal(jsonPriority.recognized_text, '下饺子');

      // 2. If Live Audio LLM fails AND spoken_text is present, fall back to spoken_text (3rd priority)
      mockStatus = 500;
      const formFallbackSpoken = new FormData();
      formFallbackSpoken.append('target_card_id', 'C1_01');
      formFallbackSpoken.append('spoken_text', '虾饺');
      formFallbackSpoken.append('audio_file', new Blob([wav], { type: 'audio/wav' }), 'fallback.wav');

      const respFallbackSpoken = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        body: formFallbackSpoken,
      });
      assert.equal(respFallbackSpoken.status, 200);
      const jsonFallbackSpoken = await respFallbackSpoken.json();
      assert.equal(jsonFallbackSpoken.mode, 'spoken_text');
      assert.equal(jsonFallbackSpoken.tier, 1);

      // 3. mock_tier STILL takes 1st priority even when audio_file + live LLM config are present!
      mockStatus = 200;
      const formMock = new FormData();
      formMock.append('target_card_id', 'C1_01');
      formMock.append('mock_tier', '1');
      formMock.append('spoken_text', '下饺子');
      formMock.append('audio_file', new Blob([wav], { type: 'audio/wav' }), 'mock.wav');

      const respMock = await fetch(`${baseUrl}/api/game/evaluate-voice`, { method: 'POST', body: formMock });
      assert.equal(respMock.status, 200);
      const jsonMock = await respMock.json();
      assert.equal(jsonMock.mode, 'mock_tier');
      assert.equal(jsonMock.tier, 1);
    } finally {
      if (prevKey === undefined) delete process.env.VOICE_LLM_API_KEY;
      else process.env.VOICE_LLM_API_KEY = prevKey;
      if (prevUrl === undefined) delete process.env.VOICE_LLM_BASE_URL;
      else process.env.VOICE_LLM_BASE_URL = prevUrl;
      await new Promise((resolve) => mockLlmServer.close(resolve));
    }
  });

  it('POST /api/game/evaluate-voice supports V2 object morph states and cross-object free-combo easter eggs', async () => {
    const morphCases = [
      // Standard object morphs (combo_easter_egg: false)
      { card: 'C1_01', obj: 'obj_dough', text: '虾饺', morph: 'perfect', combo: false, tier: 1 },
      { card: 'C1_01', obj: 'obj_dough', text: '哈交', morph: 'wobbly', combo: false, tier: 2 },
      { card: 'C1_01', obj: 'obj_dough', text: '下饺子', morph: 'monster', combo: false, tier: 3, mandarinTrap: true },
      { card: 'C1_03', obj: 'obj_bun', text: '叉烧包', morph: 'bloom', combo: false, tier: 1 },
      { card: 'C1_03', obj: 'obj_bun', text: '擦扫把', morph: 'shrunk', combo: false, tier: 3, mandarinTrap: true },
      { card: 'C2_03', obj: 'obj_pricetag', text: '平啲啦', morph: 'flat', combo: false, tier: 1 },
      { card: 'C2_03', obj: 'obj_pricetag', text: '便宜点', morph: 'inflated', combo: false, tier: 3, mandarinTrap: true },
      { card: 'C2_05', obj: 'obj_scallion', text: '搭条葱', morph: 'giant', combo: false, tier: 1 },
      { card: 'C3_01', obj: 'obj_pot', text: '鸡屁股草', morph: 'purple_smoke', combo: false, tier: 3, mandarinTrap: true },
      // Cross-object free-combo easter eggs (combo_easter_egg: true)
      { card: 'C1_01', obj: 'obj_dough', text: '大火', morph: 'burnt', combo: true, tier: 1 },
      { card: 'C1_01', obj: 'obj_dough', text: '平啲啦', morph: 'flat', combo: true, tier: 1 },
      { card: 'C1_01', obj: 'npc_uncle_bing', text: '靓仔', morph: 'blush', combo: true, tier: 1, sweetTalk: true },
      { card: 'C1_01', obj: 'obj_window', text: '饮茶', morph: 'glow', combo: true, tier: 1, score: 90, liuState: 'liu_success' },
      { card: 'C2_03', obj: 'obj_pricetag', text: '靓女', morph: 'wings', combo: true, tier: 1, score: 92, liuState: 'liu_proud', sweetTalk: true },
      { card: 'C2_02', obj: 'obj_pricetag', text: '大火', morph: 'burnt', combo: true, tier: 1 },
      { card: 'C2_05', obj: 'obj_scallion', text: '平啲啦', morph: 'flat', combo: true, tier: 1 },
      { card: 'C2_05', obj: 'obj_scallion', text: '细火', morph: 'sleepy', combo: true, tier: 1, score: 88, liuState: 'liu_unsure' },
      { card: 'C2_05', obj: 'obj_scallion', text: 'sai fo', morph: 'sleepy', combo: true, tier: 1, score: 88, liuState: 'liu_unsure' },
      { card: 'C3_01', obj: 'obj_pot', text: '靓仔', morph: 'blush', combo: true, tier: 1, sweetTalk: true },
    ];

    for (const mc of morphCases) {
      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_card_id: mc.card,
          object_id: mc.obj,
          spoken_text: mc.text,
        }),
      });
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(
        json.morph_state,
        mc.morph,
        `Expected morph_state=${mc.morph} for ${mc.obj} + "${mc.text}", got ${json.morph_state}`
      );
      assert.equal(
        json.combo_easter_egg,
        mc.combo,
        `Expected combo_easter_egg=${mc.combo} for ${mc.obj} + "${mc.text}", got ${json.combo_easter_egg}`
      );
      assert.equal(json.tier, mc.tier);
      assert.equal(json.mandarin_trap, Boolean(mc.mandarinTrap));
      assert.equal(json.is_sweet_talk, Boolean(mc.sweetTalk));
      if (mc.score !== undefined) assert.equal(json.score, mc.score);
      if (mc.liuState !== undefined) assert.equal(json.liu_state, mc.liuState);
    }

    // Two-step hidden-price flow on obj_pricetag (R2_02)
    for (const phrase of ['几多钱', '幾多錢', 'gei do cin']) {
      const revealResp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter_id: 'ch2_market',
          round_id: 'R2_02',
          object_id: 'obj_pricetag',
          spoken_text: phrase,
        }),
      });
      assert.equal(revealResp.status, 200);
      const revealJson = await revealResp.json();
      assert.equal(revealJson.tier, 1);
      assert.equal(revealJson.price_revealed_action, true);
      assert.equal(revealJson.mandarin_trap, false);
    }

    // Mandarin trap on hidden-price round must NOT reveal price
    const trapRevealResp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter_id: 'ch2_market',
        round_id: 'R2_02',
        object_id: 'obj_pricetag',
        spoken_text: '多少钱',
      }),
    });
    assert.equal(trapRevealResp.status, 200);
    const trapRevealJson = await trapRevealResp.json();
    assert.equal(trapRevealJson.tier, 3);
    assert.equal(trapRevealJson.mandarin_trap, true);
    assert.notEqual(trapRevealJson.price_revealed_action, true);
  });

  it('POST /api/game/evaluate-voice supports is_retention customer callback phrases', async () => {
    for (const phrase of ['等阵', '唔好走住', '唔好', '等一下', 'dang2 zan6']) {
      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter_id: 'ch2_market',
          is_retention: true,
          spoken_text: phrase,
        }),
      });
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(json.retention_success, true, `Expected retention_success=true for "${phrase}"`);
      assert.equal(json.tier, 1);
      assert.equal(json.mode, 'spoken_text');
      assert.equal(json.morph_state, 'perfect');
    }

    // Non-retention phrase -> retention_success: false
    const failResp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter_id: 'ch2_market',
        round_id: 'R2_01',
        is_retention: true,
        spoken_text: '今天天气不错',
      }),
    });
    assert.equal(failResp.status, 200);
    const failJson = await failResp.json();
    assert.equal(failJson.retention_success, false);
    assert.equal(failJson.tier, 3);
  });

  it('POST /api/game/zhihu-hint returns bilingual fixture_fallback offline and supports live + 1.5s timeout fallback', async () => {
    // 1. Offline fixture fallback
    const offlineResp = await fetch(`${baseUrl}/api/game/zhihu-hint`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Id': 'LIU-HINT01',
      },
      body: JSON.stringify({
        chapter_id: 'ch3_herbal',
        symptom_or_query: '说话太多喉咙痛喝什么凉茶',
        lang: 'en-US',
      }),
    });
    assert.equal(offlineResp.status, 200);
    const offlineJson = await offlineResp.json();
    assert.equal(offlineJson.source, 'fixture_fallback');
    assert.equal(offlineJson.recommended_card_id, 'C3_02');
    assert.ok(offlineJson.answer_zh.includes('罗汉果'));
    assert.ok(offlineJson.answer_en.includes('Lo Hon Gwo') || offlineJson.answer_en.includes('lo4 hon3 gwo2'));
    assert.ok(offlineJson.zhihu_url.startsWith('https://www.zhihu.com/'));

    // 2. Live Zhihu mock + timeout fallback
    let delayMs = 0;
    const mockZhihuServer = http.createServer((req, res) => {
      assert.equal(req.headers.authorization, 'Bearer test-zhihu-secret');
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            Code: 0,
            Message: 'ok',
            Data: {
              Items: [
                {
                  Title: '喉咙沙哑喝罗汉果真的管用吗 - 知乎',
                  ContentText: '罗汉果富含天然罗汉果甜苷，无需加糖就清甜润喉，是广东凉茶铺常备润喉佳品。',
                  Url: 'https://www.zhihu.com/question/12345678',
                },
              ],
            },
          })
        );
      }, delayMs);
    });

    await new Promise((resolve) => mockZhihuServer.listen(0, '127.0.0.1', resolve));
    const zhihuPort = mockZhihuServer.address().port;

    const saved = {
      live: process.env.ZHIHU_LIVE_ENABLED,
      secret: process.env.ZHIHU_ACCESS_SECRET,
      base: process.env.ZHIHU_API_BASE,
      timeout: process.env.ZHIHU_HINT_TIMEOUT_MS,
    };

    process.env.ZHIHU_LIVE_ENABLED = 'true';
    process.env.ZHIHU_ACCESS_SECRET = 'test-zhihu-secret';
    process.env.ZHIHU_API_BASE = `http://127.0.0.1:${zhihuPort}`;
    process.env.ZHIHU_HINT_TIMEOUT_MS = '150';

    try {
      // Fast live response -> zhihu_live
      const liveResp = await fetch(`${baseUrl}/api/game/zhihu-hint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter_id: 'ch3_herbal',
          symptom_or_query: '喉咙痛罗汉果',
        }),
      });
      assert.equal(liveResp.status, 200);
      const liveJson = await liveResp.json();
      assert.equal(liveJson.source, 'zhihu_live');
      assert.equal(liveJson.recommended_card_id, 'C3_02');
      assert.equal(liveJson.zhihu_url, 'https://www.zhihu.com/question/12345678');

      // Slow upstream (> 150ms) -> AbortController kicks in -> smooth fixture_fallback!
      delayMs = 450;
      const start = Date.now();
      const timeoutResp = await fetch(`${baseUrl}/api/game/zhihu-hint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter_id: 'ch3_herbal',
          symptom_or_query: '熬夜加班肝火旺',
        }),
      });
      const elapsed = Date.now() - start;
      assert.equal(timeoutResp.status, 200);
      const timeoutJson = await timeoutResp.json();
      assert.equal(timeoutJson.source, 'fixture_fallback');
      assert.equal(timeoutJson.recommended_card_id, 'C3_01');
      assert.ok(elapsed < 420, `Expected timeout fallback before 420ms, took ${elapsed}ms`);
    } finally {
      if (saved.live === undefined) delete process.env.ZHIHU_LIVE_ENABLED;
      else process.env.ZHIHU_LIVE_ENABLED = saved.live;
      if (saved.secret === undefined) delete process.env.ZHIHU_ACCESS_SECRET;
      else process.env.ZHIHU_ACCESS_SECRET = saved.secret;
      if (saved.base === undefined) delete process.env.ZHIHU_API_BASE;
      else process.env.ZHIHU_API_BASE = saved.base;
      if (saved.timeout === undefined) delete process.env.ZHIHU_HINT_TIMEOUT_MS;
      else process.env.ZHIHU_HINT_TIMEOUT_MS = saved.timeout;
      await new Promise((resolve) => mockZhihuServer.close(resolve));
    }
  });

  it('GET /api/game/hot-event returns curated chapter fallbacks offline and supports live hot list + 1.5s timeout fallback', async () => {
    // 1. Offline curated fallbacks per chapter
    const expectedFallbacks = [
      { chapterId: 'ch1_dimsum', cardId: 'C1_01', titleSub: '得闲饮茶' },
      { chapterId: 'ch2_market', cardId: 'C2_05', titleSub: '搭条葱' },
      { chapterId: 'ch3_herbal', cardId: 'C3_01', titleSub: '熬夜续命指南' },
    ];

    for (const item of expectedFallbacks) {
      const resp = await fetch(`${baseUrl}/api/game/hot-event?chapter_id=${item.chapterId}`);
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(json.source, 'fixture_fallback');
      assert.equal(json.recommended_card_id, item.cardId);
      assert.ok(json.topic_title_zh.includes(item.titleSub));
      assert.ok(json.topic_title_en && json.guest_line_zh && json.guest_line_en);
      assert.ok(json.zhihu_url.startsWith('https://www.zhihu.com/'));
    }

    // Default (no chapter_id) falls back cleanly to ch1_dimsum
    const defaultResp = await fetch(`${baseUrl}/api/game/hot-event`);
    assert.equal(defaultResp.status, 200);
    const defaultJson = await defaultResp.json();
    assert.equal(defaultJson.source, 'fixture_fallback');
    assert.equal(defaultJson.recommended_card_id, 'C1_01');

    // 2. Live Zhihu hot_list mock + timeout fallback
    let delayMs = 0;
    const mockHotServer = http.createServer((req, res) => {
      assert.equal(req.url, '/api/v1/content/hot_list');
      assert.equal(req.headers.authorization, 'Bearer test-hot-secret');
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            Code: 0,
            Message: 'ok',
            Data: {
              Items: [
                {
                  Title: '全球半导体最新格局分析 - 知乎',
                  Url: 'https://www.zhihu.com/question/111111',
                },
                {
                  Title: '广东宵夜大排档与熬夜凉茶文化为什么这么迷人？ - 知乎',
                  Url: 'https://www.zhihu.com/question/88888888',
                },
              ],
            },
          })
        );
      }, delayMs);
    });

    await new Promise((resolve) => mockHotServer.listen(0, '127.0.0.1', resolve));
    const hotPort = mockHotServer.address().port;

    const saved = {
      live: process.env.ZHIHU_LIVE_ENABLED,
      secret: process.env.ZHIHU_ACCESS_SECRET,
      base: process.env.ZHIHU_API_BASE,
      hotPath: process.env.ZHIHU_HOT_PATH,
      timeout: process.env.ZHIHU_HOT_TIMEOUT_MS,
    };

    process.env.ZHIHU_LIVE_ENABLED = 'true';
    process.env.ZHIHU_ACCESS_SECRET = 'test-hot-secret';
    process.env.ZHIHU_API_BASE = `http://127.0.0.1:${hotPort}`;
    process.env.ZHIHU_HOT_PATH = '/api/v1/content/hot_list';
    process.env.ZHIHU_HOT_TIMEOUT_MS = '150';

    try {
      // Fast live response -> picks Guangdong/food/late-night topic
      const liveResp = await fetch(`${baseUrl}/api/game/hot-event?chapter_id=ch3_herbal`);
      assert.equal(liveResp.status, 200);
      const liveJson = await liveResp.json();
      assert.equal(liveJson.source, 'zhihu_live');
      assert.equal(liveJson.recommended_card_id, 'C3_01');
      assert.ok(liveJson.topic_title_zh.includes('广东宵夜'));
      assert.equal(liveJson.zhihu_url, 'https://www.zhihu.com/question/88888888');
      assert.ok(liveJson.topic_title_en && liveJson.guest_line_zh && liveJson.guest_line_en);

      // Slow upstream (> 150ms) -> AbortController timeout -> smooth fixture_fallback
      delayMs = 450;
      const start = Date.now();
      const timeoutResp = await fetch(`${baseUrl}/api/game/hot-event?chapter_id=ch2_market`);
      const elapsed = Date.now() - start;
      assert.equal(timeoutResp.status, 200);
      const timeoutJson = await timeoutResp.json();
      assert.equal(timeoutJson.source, 'fixture_fallback');
      assert.equal(timeoutJson.recommended_card_id, 'C2_05');
      assert.ok(elapsed < 420, `Expected hot-event timeout fallback before 420ms, took ${elapsed}ms`);
    } finally {
      if (saved.live === undefined) delete process.env.ZHIHU_LIVE_ENABLED;
      else process.env.ZHIHU_LIVE_ENABLED = saved.live;
      if (saved.secret === undefined) delete process.env.ZHIHU_ACCESS_SECRET;
      else process.env.ZHIHU_ACCESS_SECRET = saved.secret;
      if (saved.base === undefined) delete process.env.ZHIHU_API_BASE;
      else process.env.ZHIHU_API_BASE = saved.base;
      if (saved.hotPath === undefined) delete process.env.ZHIHU_HOT_PATH;
      else process.env.ZHIHU_HOT_PATH = saved.hotPath;
      if (saved.timeout === undefined) delete process.env.ZHIHU_HOT_TIMEOUT_MS;
      else process.env.ZHIHU_HOT_TIMEOUT_MS = saved.timeout;
      await new Promise((resolve) => mockHotServer.close(resolve));
    }
  });

  it('BUG-50/BUG-60/BUG-61: per-word isolated mishear matcher pairs all 20 CG scenes accurately and strictly blocks cross-word & below-threshold false triggers', async () => {
    // 1. All 20 calibrated per-word independent mishear pairs must map strictly to their own CG card_id
    const positiveCases = [
      { target: 'C1_01', text: '下饺子', expectedCg: 'C1_01' },
      { target: 'C1_02', text: '收麦', expectedCg: 'C1_02' },
      { target: 'C1_03', text: '擦扫把', expectedCg: 'C1_03' },
      { target: 'C1_04', text: '阴查', expectedCg: 'C1_04' },
      { target: 'C1_05', text: '锅盖', expectedCg: 'C1_05' },
      { target: 'C1_05', text: '唔改', expectedCg: 'C1_05' }, // from real server/mishear_logs
      { target: 'C1_06', text: '停在竹', expectedCg: 'C1_06' },
      { target: 'C1_07', text: '墙粉', expectedCg: 'C1_07' },
      { target: 'C1_07', text: '成分', expectedCg: 'C1_07' }, // from real server/mishear_logs
      { target: 'C1_08', text: '马踢高', expectedCg: 'C1_08' },
      { target: 'C2_01', text: '两蚊', expectedCg: 'C2_01' },
      { target: 'C2_02', text: '鸡多前', expectedCg: 'C2_02' },
      { target: 'C2_03', text: '游客价', expectedCg: 'C2_03' },
      { target: 'C2_04', text: '插手翻', expectedCg: 'C2_04' },
      { target: 'C2_05', text: '大条虫', expectedCg: 'C2_05' },
      { target: 'C3_01', text: '鸡屁股草', expectedCg: 'C3_01' },
      { target: 'C3_02', text: '罗汉锅', expectedCg: 'C3_02' },
      { target: 'C3_03', text: '焗花蟹', expectedCg: 'C3_03' },
      { target: 'C3_04', text: '直播带货', expectedCg: 'C3_04' },
      { target: 'C3_05', text: '喷火火山', expectedCg: 'C3_05' },
      { target: 'C3_06', text: '吓哭草', expectedCg: 'C3_06' },
      { target: 'C3_08', text: '没棉花', expectedCg: 'C3_08' },
    ];

    for (const pc of positiveCases) {
      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_card_id: pc.target, spoken_text: pc.text }),
      });
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(json.mishear_cg_triggered, true, `Expected mishear CG triggered for "${pc.text}"`);
      assert.equal(json.mishear_cg_card_id, pc.expectedCg, `Expected ${pc.expectedCg} for "${pc.text}", got ${json.mishear_cg_card_id}`);
      assert.ok(json.mishear_confidence >= 0.65, `Expected confidence >= 0.65 for "${pc.text}", got ${json.mishear_confidence}`);
      assert.equal(json.mishear_cg_url, `/game-assets/cg/mishear/cg_mishear_${pc.expectedCg}.jpg`);
    }

    // 2. Below-threshold, unrelated, cross-word leakage, silence, and polite phrases MUST NOT trigger CG!
    const negativeCases = [
      { target: 'C3_01', text: '今天天气很好' },
      { target: 'C1_01', text: '   ' },
      { target: 'C1_01', text: '靓仔' }, // unrelated speech on C1_01 must NEVER trigger C1_01 mishear
      { target: 'C1_01', text: '收麦' }, // BUG-61 cross-word isolation: C1_02 gag must NEVER trigger on C1_01!
      { target: 'C1_07', text: '停在竹' }, // BUG-61 cross-word isolation: C1_06 gag must NEVER trigger on C1_07!
      { target: 'C1_03', text: '可數簿' }, // BUG-61: low-match text must not falsely fire C1_03 or C1_06!
      { target: 'C2_01', text: '帅哥' },
      { target: 'C2_02', text: '怎么卖' },
      { target: 'C1_02', text: '收据' },
      { target: 'C3_02', text: '火锅' },
      { target: 'C3_04', text: '帮我拿一下' },
      { target: 'C3_02', text: '罗汉果' },
    ];

    for (const nc of negativeCases) {
      const resp = await fetch(`${baseUrl}/api/game/evaluate-voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_card_id: nc.target, spoken_text: nc.text }),
      });
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(
        json.mishear_cg_triggered,
        false,
        `Should NOT trigger mishear CG for "${nc.text}" on ${nc.target} (got ${json.mishear_cg_card_id} @ ${json.mishear_confidence})`
      );
      assert.equal(json.mishear_cg_card_id, null);
      assert.equal(json.mishear_cg_url, null);
    }
  });

  it('GET /api/game/jev-model/status reports hf-mirror.com default mirror and ONNX repo metadata', async () => {
    const resp = await fetch(`${baseUrl}/api/game/jev-model/status`);
    assert.equal(resp.status, 200);
    const json = await resp.json();
    assert.equal(json.ok, true);
    assert.equal(typeof json.ready, 'boolean');
    assert.equal(json.repo, 'ViolaStuart/canton-bite-jev-finetuned-onnx');
    assert.equal(json.mirror_url, 'https://hf-mirror.com');
    assert.equal(json.total_files, 13);
    assert.ok(json.total_bytes > 3_500_000_000);
    assert.equal(typeof json.avg_speed_bps, 'number');

    // Verify cancel endpoint responds cleanly
    const cancelResp = await fetch(`${baseUrl}/api/game/jev-model/cancel`, { method: 'POST' });
    assert.equal(cancelResp.status, 200);
    const cancelJson = await cancelResp.json();
    assert.equal(cancelJson.ok, true);
    assert.equal(typeof cancelJson.ready, 'boolean');
  });
});
