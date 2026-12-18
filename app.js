(function () {
  'use strict';

  var sceneOrder = ['treat', 'gather', 'leisure'];
  var scenes = {
    treat: {
      title: '年末犒劳',
      sub: '给自己留白',
      prompt: '今年，留给自己的小小犒劳是什么？',
      placeholder: '比如：把今晚的自在记下来',
      defaults: ['松弛', '小确幸'],
      words: ['松弛', '小确幸', '留白', '慢下来', '独处', '好好吃饭', '微光', '温柔'],
      interval: 850,
      tempo: '慢拍 · 71 BPM'
    },
    gather: {
      title: '美食聚餐',
      sub: '围坐一桌',
      prompt: '这一桌上，你想收藏哪一种感觉？',
      placeholder: '比如：记住这一桌的笑声',
      defaults: ['热闹', '分享'],
      words: ['热闹', '分享', '同频', '暖意', '笑声', '一桌好味', '相聚', '闲谈'],
      interval: 720,
      tempo: '围桌 · 83 BPM'
    },
    leisure: {
      title: '健身休闲',
      sub: '找到节奏',
      prompt: '动静之间，哪一个瞬间属于你？',
      placeholder: '比如：沿着自己的节奏慢下来',
      defaults: ['节奏', '轻快'],
      words: ['节奏', '轻快', '伸展', '微风', '专注', '松动', '停一停', '自在'],
      interval: 980,
      tempo: '悠然 · 61 BPM'
    }
  };
  var requiredTopics = [
    '#无糖可口可乐畅爽创作小会',
    '#自在畅爽我选无糖',
    '#年度存档小工具大赏'
  ];
  var blockedTerms = ['最', '第一', '顶级', '燃脂', '减脂', '减肥', '健康', '解腻', '碾压', '吊打', '竞品比较'];
  var storageKey = 'moment-archive-2026-v2';
  var gameDuration = 20000;
  var entries = [];
  var selectedScene = 'treat';
  var selectedWords = scenes.treat.defaults.slice(0, 2);
  var currentEntry = null;
  var bookReturnScreen = 'home';
  var storageMode = 'pending';
  var storageMessage = '';
  var storageMiniTool = null;
  var storageReadyPromise = Promise.resolve();
  var game = {
    state: 'idle',
    score: 0,
    hits: 0,
    perfect: 0,
    misses: 0,
    combo: 0,
    bestCombo: 0,
    taps: 0,
    elapsed: 0,
    remaining: gameDuration,
    startedAt: 0,
    raf: 0,
    nextMissSlot: 0,
    hitSlots: Object.create(null)
  };

  var archiveCanvas = document.getElementById('archiveCanvas');
  var artImage = new Image();
  artImage.src = 'assets/archive-red-orbit-art.jpg';
  var screens = {
    home: document.getElementById('homeScreen'),
    studio: document.getElementById('studioScreen'),
    result: document.getElementById('resultScreen'),
    book: document.getElementById('bookScreen')
  };
  var sceneTabs = document.querySelectorAll('.scene-tab');
  var wordCloud = document.getElementById('wordCloud');
  var memoryInput = document.getElementById('memoryInput');
  var inputWarning = document.getElementById('inputWarning');
  var notePreview = document.getElementById('notePreview');
  var resultStatus = document.getElementById('resultStatus');
  var bookStatus = document.getElementById('bookStatus');
  var beatPanel = document.getElementById('beatPanel');
  var beatArena = document.getElementById('beatArena');
  var beatBubble = document.getElementById('beatBubble');
  var beatHint = document.getElementById('beatHint');
  var beatTapButton = document.getElementById('beatTapButton');
  var beatStartButton = document.getElementById('beatStartButton');
  var beatPauseButton = document.getElementById('beatPauseButton');
  var beatSkipButton = document.getElementById('beatSkipButton');

  function showScreen(name) {
    for (var key in screens) {
      if (Object.prototype.hasOwnProperty.call(screens, key)) screens[key].hidden = key !== name;
    }
    window.scrollTo(0, 0);
  }

  function getScene() {
    return scenes[selectedScene] || scenes.treat;
  }

  function pad2(number) {
    return number < 10 ? '0' + number : String(number);
  }

  function pad3(number) {
    var value = String(number);
    while (value.length < 3) value = '0' + value;
    return value;
  }

  function currentDate() {
    var date = new Date();
    return date.getFullYear() + '.' + pad2(date.getMonth() + 1) + '.' + pad2(date.getDate());
  }

  function setReadout(kicker, title, copy) {
    document.getElementById('beatReadoutKicker').textContent = kicker;
    document.getElementById('beatReadoutTitle').textContent = title;
    document.getElementById('beatReadoutCopy').textContent = copy;
  }

  function setBeatFeedback(message, kind) {
    beatHint.textContent = message;
    beatHint.dataset.kind = kind || 'neutral';
  }

  function updateSealButton() {
    var button = document.getElementById('sealMomentButton');
    var label = document.getElementById('sealMomentLabel');
    var wordsReady = selectedWords.length === 3;
    var gameReady = game.state === 'done' || game.state === 'skipped';
    button.disabled = !(wordsReady && gameReady);
    button.setAttribute('aria-disabled', button.disabled ? 'true' : 'false');
    if (!wordsReady) label.textContent = '还差 ' + (3 - selectedWords.length) + ' 个记忆词';
    else if (!gameReady) label.textContent = '完成节拍后生成卡片';
    else label.textContent = '生成我的时刻卡';
  }

  function renderGameStats() {
    var scene = getScene();
    var remaining = game.state === 'idle' || game.state === 'skipped'
      ? gameDuration
      : Math.max(0, gameDuration - game.elapsed);
    document.getElementById('beatTime').textContent = game.state === 'skipped' ? '—' : (remaining / 1000).toFixed(1);
    document.getElementById('beatScore').textContent = game.state === 'skipped' ? '—' : pad3(game.score);
    document.getElementById('beatHits').textContent = game.state === 'skipped' ? '—' : pad2(game.hits);
    document.getElementById('beatMisses').textContent = game.state === 'skipped' ? '—' : pad2(game.misses);
    document.getElementById('beatPanel').dataset.state = game.state;
    beatArena.dataset.state = game.state;
    beatPanel.dataset.scene = selectedScene;
    beatTapButton.disabled = game.state !== 'running';
    beatPauseButton.hidden = game.state !== 'running' && game.state !== 'paused';
    beatPauseButton.textContent = game.state === 'paused' ? '继续' : '暂停';
    beatSkipButton.hidden = game.state === 'done' || game.state === 'skipped';
    beatStartButton.hidden = game.state === 'running';
    beatStartButton.textContent = game.state === 'paused' ? '继续' : (game.state === 'done' ? '再玩一局' : (game.state === 'skipped' ? '重新开始' : '开始 20 秒'));
    document.getElementById('beatTempo').textContent = scene.tempo;
    document.getElementById('beatProgress').style.width = (Math.min(1, game.elapsed / gameDuration) * 100) + '%';
    if (game.state === 'running') {
      var phase = (game.elapsed % scene.interval) / scene.interval;
      beatBubble.style.left = (8 + phase * 84) + '%';
      beatArena.classList.toggle('is-near', Math.abs(phase - 0.5) <= 0.12);
    } else if (game.state === 'paused') {
      beatArena.classList.remove('is-near');
    } else {
      beatBubble.style.left = '8%';
      beatArena.classList.remove('is-near');
    }
  }

  function setScene(key) {
    if (!scenes[key]) return;
    selectedScene = key;
    selectedWords = scenes[key].defaults.slice(0, 2);
    memoryInput.value = '';
    inputWarning.hidden = true;
    document.getElementById('scenePrompt').textContent = scenes[key].prompt;
    document.getElementById('momentIndex').textContent = 'MOMENT ' + pad2(entries.length + 1);
    memoryInput.placeholder = scenes[key].placeholder;
    for (var i = 0; i < sceneTabs.length; i += 1) {
      var tab = sceneTabs[i];
      var active = tab.getAttribute('data-scene') === key;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    resetGame();
    renderWordCloud();
    renderOrbit();
    updateCounts();
  }

  function renderWordCloud() {
    var scene = getScene();
    wordCloud.textContent = '';
    for (var i = 0; i < scene.words.length; i += 1) {
      (function (word) {
        var chip = document.createElement('button');
        var selected = selectedWords.indexOf(word) !== -1;
        chip.type = 'button';
        chip.className = 'word-chip' + (selected ? ' is-selected' : '');
        chip.textContent = word;
        chip.setAttribute('aria-pressed', selected ? 'true' : 'false');
        chip.addEventListener('click', function () { toggleWord(word); });
        wordCloud.appendChild(chip);
      })(scene.words[i]);
    }
    document.getElementById('wordCounter').textContent = selectedWords.length + ' / 3';
    document.getElementById('wordCount').innerHTML = pad2(selectedWords.length) + ' <b>/ 03</b>';
    updateSealButton();
  }

  function toggleWord(word) {
    var index = selectedWords.indexOf(word);
    if (index !== -1) {
      if (selectedWords.length <= 1) return;
      selectedWords.splice(index, 1);
    } else {
      if (selectedWords.length >= 3) {
        inputWarning.textContent = '三个记忆泡泡已经点亮；先取消一个，再换入新词。';
        inputWarning.hidden = false;
        return;
      }
      selectedWords.push(word);
    }
    inputWarning.hidden = true;
    renderWordCloud();
    renderOrbit();
  }

  function renderOrbit() {
    var nodes = [
      document.getElementById('orbitNode1'),
      document.getElementById('orbitNode2'),
      document.getElementById('orbitNode3')
    ];
    for (var i = 0; i < nodes.length; i += 1) {
      var word = selectedWords[i];
      nodes[i].textContent = word || '＋';
      nodes[i].classList.toggle('is-empty', !word);
      nodes[i].classList.remove('node-in');
      void nodes[i].offsetWidth;
      nodes[i].classList.add('node-in');
    }
    document.getElementById('orbitEntryNo').textContent = pad2(entries.length + 1);
  }

  function resetGame() {
    if (game.raf) window.cancelAnimationFrame(game.raf);
    game.state = 'idle';
    game.score = 0;
    game.hits = 0;
    game.perfect = 0;
    game.misses = 0;
    game.combo = 0;
    game.bestCombo = 0;
    game.taps = 0;
    game.elapsed = 0;
    game.remaining = gameDuration;
    game.startedAt = 0;
    game.raf = 0;
    game.nextMissSlot = 0;
    game.hitSlots = Object.create(null);
    setReadout('20 SECONDS · YOUR OWN PACE', '静候你的第一个拍点', '亮点掠过中央时，轻点下方泡泡。');
    setBeatFeedback('分数只记录本局互动，不代表产品效果。', 'neutral');
    renderGameStats();
    updateSealButton();
  }

  function beatTargetTime(slot, interval) {
    return interval * (slot + 0.5);
  }

  function registerMissedBeats(elapsed) {
    var interval = getScene().interval;
    var lateWindow = interval * 0.44;
    while (beatTargetTime(game.nextMissSlot, interval) + lateWindow < elapsed) {
      if (!Object.prototype.hasOwnProperty.call(game.hitSlots, game.nextMissSlot)) {
        game.misses += 1;
        game.combo = 0;
        setBeatFeedback('没关系，下一颗泡泡很快到。', 'miss');
      }
      game.nextMissSlot += 1;
    }
  }

  function startAnimationLoop() {
    if (game.raf) window.cancelAnimationFrame(game.raf);
    function frame() {
      if (game.state !== 'running') return;
      game.elapsed = Math.min(gameDuration, Math.max(0, performance.now() - game.startedAt));
      game.remaining = Math.max(0, gameDuration - game.elapsed);
      registerMissedBeats(game.elapsed);
      renderGameStats();
      if (game.elapsed >= gameDuration) {
        finishGame();
        return;
      }
      game.raf = window.requestAnimationFrame(frame);
    }
    game.raf = window.requestAnimationFrame(frame);
  }

  function startGame() {
    if (game.state === 'running') return;
    if (game.state === 'paused') {
      game.startedAt = performance.now() - game.elapsed;
      game.state = 'running';
      setReadout('20 SECONDS · YOUR OWN PACE', '接住这一拍', '亮点穿过中央时，轻点下方。错过也没关系。');
      setBeatFeedback('节拍继续，找到自己的节奏。', 'neutral');
      renderGameStats();
      startAnimationLoop();
      updateSealButton();
      return;
    }
    resetGame();
    game.state = 'running';
    game.startedAt = performance.now();
    setReadout('20 SECONDS · YOUR OWN PACE', '接住这一拍', '亮点穿过中央时，轻点下方。错过也没关系。');
    setBeatFeedback('准备，跟随轨道上的亮点。', 'neutral');
    renderGameStats();
    updateSealButton();
    startAnimationLoop();
  }

  function togglePause() {
    if (game.state === 'running') {
      game.elapsed = Math.min(gameDuration, Math.max(0, performance.now() - game.startedAt));
      game.remaining = Math.max(0, gameDuration - game.elapsed);
      if (game.raf) window.cancelAnimationFrame(game.raf);
      game.raf = 0;
      game.state = 'paused';
      setReadout('PAUSED · TAKE YOUR TIME', '节拍暂停', '准备好后继续；已点亮的泡泡会保留。');
      setBeatFeedback('这一局已暂停，不会继续计时。', 'neutral');
      renderGameStats();
      updateSealButton();
    } else if (game.state === 'paused') {
      startGame();
    }
  }

  function finishGame() {
    if (game.raf) window.cancelAnimationFrame(game.raf);
    game.raf = 0;
    game.state = 'done';
    game.elapsed = gameDuration;
    game.remaining = 0;
    setReadout('ROUND COMPLETE · 20 SEC', '这一拍，收得刚刚好', game.score + ' 分 · 点亮 ' + game.hits + ' 次 · 最长连击 ' + game.bestCombo + '。');
    setBeatFeedback('本局完成，分数仅属于这场小游戏。', 'good');
    renderGameStats();
    updateSealButton();
  }

  function skipGame() {
    if (game.raf) window.cancelAnimationFrame(game.raf);
    game.raf = 0;
    game.state = 'skipped';
    game.score = 0;
    game.hits = 0;
    game.perfect = 0;
    game.misses = 0;
    game.combo = 0;
    game.bestCombo = 0;
    game.taps = 0;
    game.elapsed = 0;
    game.remaining = gameDuration;
    game.hitSlots = Object.create(null);
    setReadout('NO SCORE · YOUR OWN PACE', '不计分，也可以存档', '轻轻略过节拍，接着挑选这一刻的三个词。');
    setBeatFeedback('本局已略过；存档卡不会显示节拍分。', 'neutral');
    renderGameStats();
    updateSealButton();
  }

  function tapBeat() {
    if (game.state !== 'running') return;
    var now = performance.now();
    game.elapsed = Math.min(gameDuration, Math.max(0, now - game.startedAt));
    if (game.elapsed >= gameDuration) {
      registerMissedBeats(game.elapsed);
      finishGame();
      return;
    }
    var interval = getScene().interval;
    var slot = Math.round((game.elapsed - interval * 0.5) / interval);
    if (slot < 0) slot = 0;
    var target = beatTargetTime(slot, interval);
    var delta = game.elapsed - target;
    var distance = Math.abs(delta);
    var lateWindow = interval * 0.44;
    game.taps += 1;
    if (Object.prototype.hasOwnProperty.call(game.hitSlots, slot)) {
      setBeatFeedback('这一拍已点亮，等下一颗泡泡。', 'neutral');
      return;
    }
    if (distance > lateWindow) {
      setBeatFeedback(delta < 0 ? '再等一瞬，亮点正在靠近中央。' : '这一拍已经经过，接住下一颗。', 'miss');
      return;
    }
    game.hitSlots[slot] = true;
    game.hits += 1;
    game.combo += 1;
    game.bestCombo = Math.max(game.bestCombo, game.combo);
    var perfectWindow = Math.min(118, interval * 0.14);
    var closeWindow = Math.min(240, interval * 0.30);
    if (distance <= perfectWindow) {
      game.score += 10;
      game.perfect += 1;
      setBeatFeedback('正中拍点　+10', 'perfect');
    } else if (distance <= closeWindow) {
      game.score += 6;
      setBeatFeedback('贴近节拍　+6', 'good');
    } else {
      game.score += 2;
      setBeatFeedback('泡泡点亮　+2', 'okay');
    }
    renderGameStats();
  }

  function riskyText(text) {
    var value = String(text || '').replace(/\s/g, '');
    for (var i = 0; i < blockedTerms.length; i += 1) {
      if (value.indexOf(blockedTerms[i]) !== -1) return true;
    }
    return false;
  }

  function roundedRect(context, x, y, width, height, radius) {
    var r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  function drawArtCover(context, x, y, width, height, focusX, focusY) {
    context.fillStyle = '#111012';
    context.fillRect(x, y, width, height);
    if (!artImage.complete || !artImage.naturalWidth) return;
    var scale = Math.max(width / artImage.naturalWidth, height / artImage.naturalHeight);
    var drawWidth = artImage.naturalWidth * scale;
    var drawHeight = artImage.naturalHeight * scale;
    var alignX = typeof focusX === 'number' ? focusX : .5;
    var alignY = typeof focusY === 'number' ? focusY : .5;
    context.drawImage(artImage, x + (width - drawWidth) * alignX, y + (height - drawHeight) * alignY, drawWidth, drawHeight);
  }

  function drawWrapped(context, text, x, y, maxWidth, lineHeight, font, color, align) {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align || 'left';
    var lines = [];
    var line = '';
    var chars = String(text || '').split('');
    for (var i = 0; i < chars.length; i += 1) {
      var next = line + chars[i];
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = chars[i];
      } else line = next;
    }
    if (line) lines.push(line);
    for (var j = 0; j < lines.length && j < 4; j += 1) context.fillText(lines[j], x, y + j * lineHeight);
    return y + Math.min(lines.length, 4) * lineHeight;
  }

  function drawEntryCard(entry, index, total) {
    var context = archiveCanvas.getContext('2d');
    var width = archiveCanvas.width;
    var height = archiveCanvas.height;
    var artHeight = 700;
    context.fillStyle = '#f6f1e8';
    context.fillRect(0, 0, width, height);
    drawArtCover(context, 0, 0, width, artHeight, .5, .48);

    var shade = context.createLinearGradient(0, 0, 0, artHeight);
    shade.addColorStop(0, 'rgba(5,4,6,.28)');
    shade.addColorStop(.52, 'rgba(5,4,6,.02)');
    shade.addColorStop(1, 'rgba(5,4,6,.74)');
    context.fillStyle = shade;
    context.fillRect(0, 0, width, artHeight);

    context.fillStyle = '#fff';
    context.textAlign = 'left';
    context.font = '800 27px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('无糖可口可乐', 78, 91);
    context.fillStyle = '#ef3340';
    context.fillRect(78, 111, 86, 5);
    context.textAlign = 'right';
    context.fillStyle = 'rgba(255,255,255,.88)';
    context.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText('MOMENT  ' + pad2(index + 1) + ' / ' + pad2(total), width - 78, 91);

    context.textAlign = 'left';
    context.fillStyle = 'rgba(255,255,255,.78)';
    context.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('MY 2026  /  A LITTLE MOMENT, KEPT', 82, 418);
    context.fillStyle = '#fff';
    context.font = '900 86px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText(entry.sceneTitle, 76, 532);
    context.fillStyle = 'rgba(255,255,255,.82)';
    context.font = '500 24px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText(entry.date + '    ·    自在时刻档案', 82, 582);

    context.fillStyle = '#e3202d';
    context.fillRect(0, artHeight, width, 8);
    context.fillStyle = '#f6f1e8';
    context.fillRect(0, artHeight + 8, width, height - artHeight - 8);

    context.textAlign = 'left';
    context.fillStyle = '#b30f1d';
    context.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText('THREE LITTLE WORDS', 82, 773);
    context.fillStyle = '#827a72';
    context.font = '600 18px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.textAlign = 'right';
    context.fillText('这一刻的三个坐标', width - 82, 773);

    var chipX = 80;
    var chipY = 807;
    for (var w = 0; w < entry.words.length; w += 1) {
      var chipText = entry.words[w];
      context.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
      var chipWidth = context.measureText(chipText).width + 42;
      if (chipX + chipWidth > width - 78) {
        chipX = 80;
        chipY += 62;
      }
      roundedRect(context, chipX, chipY, chipWidth, 48, 24);
      context.fillStyle = w === 0 ? '#e3202d' : (w === 1 ? '#fffdf8' : '#181511');
      context.fill();
      context.strokeStyle = w === 1 ? 'rgba(24,21,17,.18)' : 'rgba(24,21,17,.08)';
      context.lineWidth = 1.5;
      context.stroke();
      context.fillStyle = w === 1 ? '#181511' : '#fff';
      context.textAlign = 'center';
      context.fillText(chipText, chipX + chipWidth / 2, chipY + 32);
      chipX += chipWidth + 12;
    }

    var noteY = Math.max(927, chipY + 92);
    context.strokeStyle = 'rgba(24,21,17,.13)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(80, noteY - 28);
    context.lineTo(width - 80, noteY - 28);
    context.stroke();
    context.textAlign = 'left';
    context.fillStyle = '#827a72';
    context.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('我想把这一刻记下来', 82, noteY + 4);
    var memo = entry.caption || '一段自在时刻，留在今年。';
    drawWrapped(context, '“' + memo + '”', 80, noteY + 66, width - 160, 45, '700 36px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif', '#181511', 'left');

    var scoreY = 1194;
    roundedRect(context, 78, scoreY - 40, width - 156, 83, 18);
    context.fillStyle = '#eee7dc';
    context.fill();
    context.textAlign = 'left';
    context.fillStyle = '#827a72';
    context.font = '700 16px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText(entry.played ? '20 秒泡泡节拍' : '这一刻 · 自由存档', 101, scoreY - 2);
    context.fillStyle = '#181511';
    context.font = '800 25px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText(entry.played ? ('得分 ' + entry.score + '  ·  点亮 ' + entry.hits + ' 次') : '不计分，也值得被记住', 101, scoreY + 27);

    context.fillStyle = '#e3202d';
    context.fillRect(80, 1300, 44, 4);
    context.fillStyle = '#181511';
    context.textAlign = 'left';
    context.font = '800 23px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('自在畅爽我选无糖', 80, 1351);
    context.textAlign = 'right';
    context.fillStyle = '#827a72';
    context.font = '700 16px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText(pad2(index + 1) + '  /  ' + pad2(total), width - 80, 1351);
    return archiveCanvas.toDataURL('image/jpeg', .92);
  }

  function drawBookCover() {
    var context = archiveCanvas.getContext('2d');
    var width = archiveCanvas.width;
    var height = archiveCanvas.height;
    var artHeight = 835;
    context.fillStyle = '#f6f1e8';
    context.fillRect(0, 0, width, height);
    drawArtCover(context, 0, 0, width, artHeight, .5, .49);
    var shade = context.createLinearGradient(0, 0, 0, artHeight);
    shade.addColorStop(0, 'rgba(5,4,6,.38)');
    shade.addColorStop(.42, 'rgba(5,4,6,.05)');
    shade.addColorStop(1, 'rgba(5,4,6,.73)');
    context.fillStyle = shade;
    context.fillRect(0, 0, width, artHeight);

    context.fillStyle = '#fff';
    context.textAlign = 'left';
    context.font = '800 27px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('无糖可口可乐', 82, 96);
    context.fillStyle = '#ef3340';
    context.fillRect(82, 117, 88, 5);
    context.fillStyle = 'rgba(255,255,255,.82)';
    context.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText('PERSONAL MOMENT ARCHIVE  /  2026', 84, 270);
    context.fillStyle = '#fff';
    context.font = '900 93px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('自在时刻', 78, 410);
    context.font = '800 68px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('年末档案册', 82, 500);
    context.fillStyle = 'rgba(255,255,255,.85)';
    context.font = '600 23px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('给今年的每一个小瞬间，留个位置。', 85, 558);

    context.fillStyle = '#b30f1d';
    context.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText('YOUR YEAR, IN LITTLE MOMENTS', 84, 922);
    context.fillStyle = '#181511';
    context.font = '900 47px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('收录 ' + entries.length + ' 个自在瞬间', 82, 1000);
    context.fillStyle = '#827a72';
    context.font = '500 22px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('每一页，都是你自己的生活坐标。', 85, 1053);

    context.fillStyle = '#e3202d';
    context.beginPath();
    context.arc(907, 1175, 70, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.textAlign = 'center';
    context.font = '900 45px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText(pad2(entries.length), 907, 1191);
    context.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
    context.fillText('MOMENTS', 907, 1213);

    context.fillStyle = '#e3202d';
    context.fillRect(82, 1233, 48, 4);
    context.textAlign = 'left';
    context.fillStyle = '#181511';
    context.font = '800 25px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('自在畅爽我选无糖', 82, 1300);
    context.fillStyle = '#827a72';
    context.font = '500 18px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText('无糖可口可乐   ·   2026 年末存档', 85, 1343);
    return archiveCanvas.toDataURL('image/jpeg', .92);
  }

  function isBrowserPrototypePreview() {
    var host = String(window.location.hostname || '').toLowerCase();
    var search = String(window.location.search || '');
    return window.location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.slice(-8) === '.e2b.app' || search.indexOf('preview=local') !== -1;
  }

  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    var value = env && env.buildVersion;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
    var version = Number(value);
    return Number.isSafeInteger(version) ? version : null;
  }

  async function resolveBuildVersion(miniTool) {
    var xhs = window.xhs;
    var buildVersion = readBuildVersion(xhs && xhs.launchOptions);
    if (buildVersion !== null) return buildVersion;
    if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') return null;
    try {
      var launchOptions = await miniTool.getLaunchOptions();
      return readBuildVersion(launchOptions);
    } catch (error) {
      return null;
    }
  }

  async function getContainerCapability(methodNames, minimumClientVersion) {
    var xhs = window.xhs;
    var miniTool = xhs && xhs.miniTool;
    if (!xhs || !miniTool) return { ok: false, reason: '小红书容器接口未就绪；没有调用原生能力。' };
    var buildVersion = await resolveBuildVersion(miniTool);
    if (buildVersion === null) return { ok: false, reason: '无法确认小红书客户端版本；为避免误用，未调用原生能力。' };
    var clientVersion = Math.floor(buildVersion / 1000);
    if (clientVersion < minimumClientVersion) {
      var major = Math.floor(minimumClientVersion / 1000);
      var minor = Math.floor(minimumClientVersion / 10) % 100;
      var patch = minimumClientVersion % 10;
      return { ok: false, reason: '此能力需要小红书客户端 ' + major + '.' + minor + '.' + patch + ' 或更新版本。' };
    }
    for (var i = 0; i < methodNames.length; i += 1) {
      if (typeof miniTool[methodNames[i]] !== 'function') return { ok: false, reason: '当前小红书容器未提供所需能力；没有切换到浏览器存储。' };
    }
    return { ok: true, miniTool: miniTool, clientVersion: clientVersion };
  }

  function serializeEntries() {
    return JSON.stringify(entries.map(function (entry) {
      return {
        sceneKey: entry.sceneKey,
        words: entry.words,
        caption: entry.caption,
        date: entry.date,
        score: entry.score,
        played: entry.played,
        hits: entry.hits,
        perfect: entry.perfect,
        bestCombo: entry.bestCombo
      };
    }));
  }

  function decodeEntries(raw) {
    var saved = JSON.parse(raw);
    if (!Array.isArray(saved) || saved.length > 3) throw new Error('档案数据格式无效');
    var restored = [];
    for (var i = 0; i < saved.length; i += 1) {
      var item = saved[i];
      if (!item || !scenes[item.sceneKey] || !Array.isArray(item.words) || item.words.length !== 3) throw new Error('档案记录不完整');
      for (var j = 0; j < item.words.length; j += 1) if (typeof item.words[j] !== 'string') throw new Error('关键词格式无效');
      var played = Boolean(item.played);
      if (played && typeof item.score !== 'number') throw new Error('节拍成绩格式无效');
      restored.push({
        sceneKey: item.sceneKey,
        sceneTitle: scenes[item.sceneKey].title,
        scenePrompt: scenes[item.sceneKey].prompt,
        words: item.words.slice(0, 3),
        caption: String(item.caption || '').slice(0, 24),
        date: String(item.date || currentDate()),
        score: typeof item.score === 'number' ? item.score : null,
        played: played,
        hits: Number(item.hits) || 0,
        perfect: Number(item.perfect) || 0,
        bestCombo: Number(item.bestCombo) || 0,
        cardData: ''
      });
    }
    return restored;
  }

  async function initializeStorage() {
    if (!window.xhs && isBrowserPrototypePreview()) {
      storageMode = 'browser-preview';
      try {
        var browserData = window.localStorage.getItem(storageKey);
        entries = browserData ? decodeEntries(browserData) : [];
      } catch (error) {
        storageMode = 'browser-error';
        storageMessage = '浏览器本地档案读取失败；为避免覆盖已有数据，本次不写入。';
      }
      updateCounts();
      if (artImage.complete && artImage.naturalWidth) regenerateStoredCards();
      return;
    }

    var xhs = window.xhs;
    var miniTool = xhs && xhs.miniTool;
    if (!xhs || !miniTool) {
      storageMode = 'unavailable';
      storageMessage = '未检测到小红书容器存储能力；不会回退到浏览器存储。本次档案仅保留在当前页面会话。';
      updateCounts();
      return;
    }
    var buildVersion = await resolveBuildVersion(miniTool);
    if (buildVersion === null) {
      storageMode = 'unavailable';
      storageMessage = '无法确认客户端版本，已停止本地持久化；不会回退到浏览器存储。';
      updateCounts();
      return;
    }
    var clientVersion = Math.floor(buildVersion / 1000);
    if (clientVersion < 9460) {
      storageMode = 'unavailable';
      storageMessage = '小工具档案存储需要小红书客户端 9.46.0 或更新版本。';
      updateCounts();
      return;
    }
    if (typeof miniTool.getStorage !== 'function' || typeof miniTool.setStorage !== 'function') {
      storageMode = 'unavailable';
      storageMessage = '当前小红书容器未提供完整 Storage 能力；不会回退到浏览器存储。';
      updateCounts();
      return;
    }
    storageMiniTool = miniTool;
    try {
      var result = await miniTool.getStorage({ key: storageKey });
      if (!result || typeof result.data === 'undefined') throw new Error('Storage 返回格式无效');
      if (result.data === null || result.data === '') entries = [];
      else if (typeof result.data === 'string') entries = decodeEntries(result.data);
      else throw new Error('Storage 数据类型无效');
      storageMode = 'container';
      storageMessage = '';
    } catch (error) {
      storageMode = 'error';
      storageMessage = '读取小工具档案失败；为避免覆盖已有数据，本次不会切换到浏览器存储。';
    }
    updateCounts();
    if (artImage.complete && artImage.naturalWidth) regenerateStoredCards();
  }

  async function persistEntries() {
    var serialized;
    try {
      serialized = serializeEntries();
    } catch (error) {
      storageMessage = '档案数据暂时无法序列化；请稍后重试或保持当前页面打开。';
      return false;
    }
    if (storageMode === 'browser-preview') {
      try {
        window.localStorage.setItem(storageKey, serialized);
        return true;
      } catch (error) {
        storageMode = 'browser-error';
        storageMessage = '浏览器未能保存档案；刷新或关闭可能丢失本次更改，请保持页面打开。';
        return false;
      }
    }
    if (storageMode !== 'container' || !storageMiniTool || typeof storageMiniTool.setStorage !== 'function') {
      if (!storageMessage) storageMessage = '当前环境无法确认本地持久化；档案仅保留在当前页面会话。';
      return false;
    }
    try {
      var saved = await storageMiniTool.setStorage({ key: storageKey, data: serialized });
      if (saved && saved.errMsg === 'setStorage:ok') return true;
      storageMessage = '本次 Storage 未确认写入成功；档案仍在当前页面，请保持页面打开并稍后重试。';
      return false;
    } catch (error) {
      storageMessage = '本次 Storage 写入失败；没有回退到浏览器存储，档案暂仅在当前页面，请稍后重试。';
      return false;
    }
  }

  function regenerateStoredCards() {
    if (!artImage.complete || !artImage.naturalWidth) return;
    for (var i = 0; i < entries.length; i += 1) entries[i].cardData = drawEntryCard(entries[i], i, 3);
    if (currentEntry) {
      for (var j = 0; j < entries.length; j += 1) {
        if (entries[j].date === currentEntry.date && entries[j].sceneKey === currentEntry.sceneKey && entries[j].caption === currentEntry.caption) {
          currentEntry = entries[j];
          break;
        }
      }
    }
    if (!screens.book.hidden && entries.length) renderBook();
    if (!screens.result.hidden && currentEntry) renderResult(currentEntry);
  }

  function updateCounts() {
    var count = entries.length;
    document.getElementById('studioEntryCount').textContent = String(count);
    document.getElementById('studioBookCount').textContent = String(count);
    document.getElementById('resultBookCount').textContent = String(count);
    document.getElementById('bookHeaderCount').textContent = String(count);
    document.getElementById('homeBookCount').textContent = String(count);
    document.getElementById('homeBookButton').hidden = count === 0;
    document.getElementById('enterStudioLabel').textContent = count > 0 ? '继续收集时刻' : '开始收集时刻';
    document.getElementById('addAnotherButton').textContent = count >= 3 ? '三枚时刻已收录' : '再收集一个时刻  ＋';
    document.getElementById('addAnotherButton').disabled = count >= 3;
    document.getElementById('addAnotherFromBook').hidden = count >= 3;
  }

  async function openStudio() {
    await storageReadyPromise;
    if (entries.length >= 3) {
      openBook();
      return;
    }
    var preferredScene = sceneOrder[entries.length % sceneOrder.length];
    setScene(preferredScene);
    showScreen('studio');
  }

  async function createEntry() {
    await storageReadyPromise;
    if (selectedWords.length !== 3) {
      inputWarning.textContent = '再点亮一个记忆泡泡，让这张星图完整。';
      inputWarning.hidden = false;
      return;
    }
    if (game.state !== 'done' && game.state !== 'skipped') {
      inputWarning.textContent = '先完成 20 秒节拍，或点「略过本局」后继续存档。';
      inputWarning.hidden = false;
      document.getElementById('beatPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (riskyText(memoryInput.value)) {
      inputWarning.textContent = '这句话含有不适合活动文案的表达，请换一种说法。';
      inputWarning.hidden = false;
      memoryInput.focus();
      return;
    }
    var scene = getScene();
    var entry = {
      sceneKey: selectedScene,
      sceneTitle: scene.title,
      scenePrompt: scene.prompt,
      words: selectedWords.slice(0, 3),
      caption: (memoryInput.value || '').trim(),
      date: currentDate(),
      score: game.state === 'done' ? game.score : null,
      played: game.state === 'done',
      hits: game.state === 'done' ? game.hits : 0,
      perfect: game.state === 'done' ? game.perfect : 0,
      bestCombo: game.state === 'done' ? game.bestCombo : 0,
      cardData: ''
    };
    entry.cardData = drawEntryCard(entry, entries.length, 3);
    entries.push(entry);
    currentEntry = entry;
    updateCounts();
    renderResult(entry);
    showScreen('result');
    var persisted = await persistEntries();
    if (persisted) {
      resultStatus.textContent = storageMode === 'browser-preview'
        ? '本地预览：档案已保存在当前浏览器。'
        : '档案已保存在当前小工具的本地空间。';
    } else resultStatus.textContent = storageMessage || '档案暂时只保留在当前页面会话。';
  }

  function renderResult(entry) {
    document.getElementById('resultTitle').textContent = entry.sceneTitle + ' · 已封存';
    document.getElementById('resultSubtitle').textContent = entry.played
      ? '本局 ' + entry.score + ' 分 · 点亮 ' + entry.hits + ' 次，把节拍也收进档案。'
      : '不计分，也把这份自在时刻留在 2026。';
    document.getElementById('entryCardPreview').src = entry.cardData;
    document.getElementById('entryCardPreview').alt = entry.sceneTitle + '时刻档案卡';
    document.getElementById('cardCounter').innerHTML = pad2(entries.length) + ' <i>/</i> 03';
    var wordRow = document.getElementById('resultWordRow');
    wordRow.textContent = '';
    for (var i = 0; i < entry.words.length; i += 1) {
      var pill = document.createElement('span');
      pill.className = 'result-word-pill';
      pill.textContent = entry.words[i];
      wordRow.appendChild(pill);
    }
    document.getElementById('resultStatus').textContent = '';
    document.getElementById('notePreview').hidden = true;
    updateCounts();
  }

  function renderBook() {
    var count = entries.length;
    if (!count) return;
    document.getElementById('bookDescription').textContent = count === 1
      ? '你已经为今年收录了 1 个自在瞬间；还可以继续添加，或现在装订。'
      : '你已经为今年收录了 ' + count + ' 个自在瞬间；每一页都是不同的生活坐标。';
    document.getElementById('bookCoverPreview').src = drawBookCover();
    var pages = document.getElementById('bookPages');
    pages.textContent = '';
    for (var i = 0; i < entries.length; i += 1) {
      (function (entry, index) {
        var card = document.createElement('article');
        var image = document.createElement('img');
        var label = document.createElement('span');
        var title = document.createElement('p');
        card.className = 'book-page-card';
        image.src = entry.cardData;
        image.alt = entry.sceneTitle + '档案页';
        label.textContent = pad2(index + 1);
        title.textContent = entry.sceneTitle + ' · ' + entry.words.join(' / ');
        card.appendChild(image);
        card.appendChild(label);
        card.appendChild(title);
        pages.appendChild(card);
      })(entries[i], i);
    }
    document.getElementById('bookStatus').textContent = '';
    document.getElementById('bookNotePreview').hidden = true;
    updateCounts();
  }

  function openBook() {
    if (!entries.length) return;
    bookReturnScreen = !screens.result.hidden ? 'result' : (!screens.studio.hidden ? 'studio' : 'home');
    renderBook();
    showScreen('book');
  }

  function makeNoteText(list) {
    var sceneNames = [];
    for (var i = 0; i < list.length; i += 1) sceneNames.push(list[i].sceneTitle);
    var uniqueNames = [];
    for (var j = 0; j < sceneNames.length; j += 1) {
      if (uniqueNames.indexOf(sceneNames[j]) === -1) uniqueNames.push(sceneNames[j]);
    }
    var summary = uniqueNames.join('、');
    return '我把「' + summary + '」里的自在时刻，收进了 2026 年末档案。\n' +
      '无糖可口可乐\n' +
      '自在畅爽我选无糖\n\n' +
      requiredTopics.join(' ');
  }

  function prepareNotePreview(text, imageCount) {
    var preview = '标题：我的 2026 自在时刻档案\n配图：' + imageCount + ' 张存档图\n\n' + text;
    document.getElementById('notePreview').value = preview;
    document.getElementById('notePreview').hidden = false;
    document.getElementById('bookNotePreview').value = preview;
    document.getElementById('bookNotePreview').hidden = false;
  }

  async function postNoteFor(list, target) {
    if (!list || !list.length) return;
    var text = makeNoteText(list);
    var cover = drawBookCover();
    var images = [cover];
    for (var i = 0; i < list.length; i += 1) images.push(list[i].cardData);
    prepareNotePreview(text, images.length);
    var status = target === 'book' ? bookStatus : resultStatus;
    if (!window.xhs && isBrowserPrototypePreview()) {
      status.textContent = '本地预览模式：原生发布页未启用；标题、正文和三个话题已显示。';
      return;
    }
    status.textContent = '正在确认客户端版本并装订图片…';
    var capability = await getContainerCapability(['postNote'], 9430);
    if (!capability.ok) {
      status.textContent = capability.reason;
      return;
    }
    var miniTool = capability.miniTool;
    status.textContent = '正在打开小红书笔记发布页…';
    try {
      var media = [];
      for (var j = 0; j < images.length; j += 1) {
        var url = images[j];
        if (typeof miniTool.writeTempFile === 'function') {
          try {
            var fileResult = await miniTool.writeTempFile({ data: images[j] });
            if (fileResult && fileResult.filePath) url = fileResult.filePath;
          } catch (writeError) { url = images[j]; }
        }
        media.push({ url: url });
      }
      await miniTool.postNote({
        title: '我的2026自在时刻档案',
        content: text,
        pageType: 'photo_publish',
        mediaInfo: { image_resources: media }
      });
      status.textContent = '发布页已打开；是否发布及审核结果以小红书页面为准。';
    } catch (error) {
      status.textContent = '发布页暂未打开。你的档案仍在本页，可以稍后重试。';
    }
  }

  async function saveImage(dataUrl, target) {
    var status = target === 'book' ? bookStatus : resultStatus;
    if (!window.xhs && isBrowserPrototypePreview()) {
      status.textContent = '浏览器本地预览不支持相册保存；请在小红书小工具容器中使用此功能。';
      return;
    }
    status.textContent = '正在确认客户端版本与相册权限…';
    var capability = await getContainerCapability(['saveImageToPhotosAlbum'], 9420);
    if (!capability.ok) {
      status.textContent = capability.reason;
      return;
    }
    var miniTool = capability.miniTool;
    status.textContent = '正在保存档案图…';
    try {
      var filePath = dataUrl;
      if (typeof miniTool.writeTempFile === 'function') {
        try {
          var fileResult = await miniTool.writeTempFile({ data: dataUrl });
          if (fileResult && fileResult.filePath) filePath = fileResult.filePath;
        } catch (writeError) { filePath = dataUrl; }
      }
      await miniTool.saveImageToPhotosAlbum({ filePath: filePath });
      status.textContent = '档案图已保存；发布与否由你决定。';
    } catch (error) {
      status.textContent = '保存未完成，请检查相册权限后重试。';
    }
  }

  function bindEvents() {
    document.getElementById('enterStudioButton').addEventListener('click', openStudio);
    document.getElementById('homeBookButton').addEventListener('click', openBook);
    document.getElementById('studioBackButton').addEventListener('click', function () { showScreen('home'); updateCounts(); });
    document.getElementById('studioBookButton').addEventListener('click', openBook);
    document.getElementById('resultBackButton').addEventListener('click', function () { showScreen('studio'); });
    document.getElementById('resultBookButton').addEventListener('click', openBook);
    document.getElementById('openBookFromResult').addEventListener('click', openBook);
    document.getElementById('bookBackButton').addEventListener('click', function () { showScreen(bookReturnScreen); });
    document.getElementById('addAnotherButton').addEventListener('click', openStudio);
    document.getElementById('addAnotherFromBook').addEventListener('click', openStudio);
    document.getElementById('postSingleButton').addEventListener('click', function () {
      if (currentEntry) postNoteFor([currentEntry], 'result');
    });
    document.getElementById('postBookButton').addEventListener('click', function () { postNoteFor(entries, 'book'); });
    document.getElementById('saveEntryButton').addEventListener('click', function () {
      if (currentEntry) saveImage(currentEntry.cardData, 'result');
    });
    document.getElementById('saveBookCoverButton').addEventListener('click', function () { saveImage(drawBookCover(), 'book'); });
    document.getElementById('sealMomentButton').addEventListener('click', createEntry);
    beatStartButton.addEventListener('click', startGame);
    beatPauseButton.addEventListener('click', togglePause);
    beatSkipButton.addEventListener('click', skipGame);
    beatTapButton.addEventListener('click', tapBeat);
    for (var i = 0; i < sceneTabs.length; i += 1) {
      sceneTabs[i].addEventListener('click', function () { setScene(this.getAttribute('data-scene')); });
    }
    memoryInput.addEventListener('input', function () {
      if (riskyText(memoryInput.value)) {
        inputWarning.textContent = '这句话含有不适合活动文案的表达，请换一种说法。';
        inputWarning.hidden = false;
      } else inputWarning.hidden = true;
    });
  }

  artImage.onload = regenerateStoredCards;
  bindEvents();
  renderWordCloud();
  renderOrbit();
  renderGameStats();
  updateCounts();
  updateSealButton();
  storageReadyPromise = initializeStorage();
})();
