/* Demo content. Replace this array with a real word source when connecting a backend. */
window.WORD_MATTER_DATA = [
  {
    word: "fragile",
    meaning: "脆弱的，易碎的",
    part: "adjective",
    ipa: "/ˈfrædʒaɪl/",
    example: "Handle the glass with care — it is _____.",
    effect: "glass",
    effectLabel: "玻璃态",
    success: "裂纹已经愈合。现在，这个词拥有了重量。",
    accent: "mint",
    physics: { mass: 0.15, heat: 0.05, elasticity: 0.12, luminance: 0.78 },
    nearMiss: [
      {
        word: "fragrant",
        tip: "fragrant /ˈfreɪɡrənt/ 是“芳香的”；fragile 是“易碎的”，只差一个 n。",
      },
      {
        word: "fragment",
        tip: "fragment 是“碎片”，与 fragile 同源于 frag-（打碎），但它已经是名词。",
      },
    ],
  },
  {
    word: "volcano",
    meaning: "火山",
    part: "noun",
    ipa: "/vɒlˈkeɪnəʊ/",
    example: "The sleeping _____ began to rumble beneath the island.",
    effect: "volcano",
    effectLabel: "熔岩态",
    success: "岩浆从字母的缝隙中醒来。这个词正在发热。",
    accent: "ember",
    physics: { mass: 0.92, heat: 0.96, elasticity: 0.16, luminance: 0.34 },
    nearMiss: [
      {
        word: "volley",
        tip: "volley 是“齐射、截击”，vol-ley；volcano 才是有岩浆的那座山。",
      },
      {
        word: "vocal",
        tip: "vocal 是“声音的”，vo-cal；volcano 中间多出 -an-，多了一座山。",
      },
    ],
  },
  {
    word: "whisper",
    meaning: "低语；耳语",
    part: "verb · noun",
    ipa: "/ˈwɪspə(r)/",
    example: "She leaned closer to _____ the secret.",
    effect: "whisper",
    effectLabel: "雾化态",
    success: "声音轻轻散开，却没有消失。它留在了空气里。",
    accent: "mist",
    physics: { mass: 0.06, heat: 0.12, elasticity: 0.32, luminance: 0.52 },
    nearMiss: [
      {
        word: "whisker",
        tip: "whisker 是“胡须”，结尾 -er；whisper 结尾 -per，是低语。",
      },
      {
        word: "whistle",
        tip: "whistle 是“口哨”，结尾 -tle；whisper 是更低、更轻的气声。",
      },
    ],
  },
  {
    word: "bounce",
    meaning: "弹起；反弹",
    part: "verb",
    ipa: "/baʊns/",
    example: "Drop the ball and watch it _____ back into your hand.",
    effect: "bounce",
    effectLabel: "弹性态",
    success: "单词落地，又稳稳回到你的手中。",
    accent: "lime",
    physics: { mass: 0.3, heat: 0.2, elasticity: 0.96, luminance: 0.62 },
    nearMiss: [
      {
        word: "pounce",
        tip: "pounce 是“猛扑”，开头 p；bounce 是“弹起”，开头 b。",
      },
      {
        word: "bouncy",
        tip: "bouncy 是形容词“有弹性的”；bounce 是动词或名词，结尾少一个 y。",
      },
    ],
  },
  {
    word: "gravity",
    meaning: "重力；引力",
    part: "noun",
    ipa: "/ˈɡrævəti/",
    example: "_____ keeps every wandering object close to the Earth.",
    effect: "gravity",
    effectLabel: "引力态",
    success: "所有字母都找到了自己的重心。这个词不再漂浮。",
    accent: "gold",
    physics: { mass: 0.95, heat: 0.14, elasticity: 0.06, luminance: 0.4 },
    nearMiss: [
      {
        word: "gratify",
        tip: "gratify 是“使满足”，结尾 -tify；gravity 结尾 -vity，是重力。",
      },
      {
        word: "grave",
        tip: "grave 是“坟墓、严重的”；gravity 是它引申出的“重力”。",
      },
    ],
  },
  {
    word: "bloom",
    meaning: "开花；繁盛",
    part: "verb · noun",
    ipa: "/bluːm/",
    example: "After the long winter, the garden began to _____.",
    effect: "bloom",
    effectLabel: "生长态",
    success: "字母从轨道中生根。一个新的词正在开花。",
    accent: "leaf",
    physics: { mass: 0.24, heat: 0.38, elasticity: 0.56, luminance: 0.82 },
    nearMiss: [
      {
        word: "broom",
        tip: "broom 是“扫帚”，多一个 r；bloom 是“开花”。",
      },
      {
        word: "blossom",
        tip: "blossom 也指“开花”，但更常用于果树与花本身。",
      },
    ],
  },
];
