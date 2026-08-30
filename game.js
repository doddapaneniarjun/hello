/* ==========================================================================
 * Landlord's Table — game.js
 *
 * The whole game in one file, in seven sections, each with its own banner:
 *
 *   data    static board, cards and personalities
 *   engine  the rulebook, as a pure reducer over serializable state
 *   ai      house players
 *   net     WebSocket client        (browser only)
 *   ui      everything DOM          (browser only)
 *   main    screens and session     (browser only)
 *   server  the online table server (Node only)
 *
 * It loads in two places on purpose. In a browser it attaches LTData,
 * LTEngine, LTAI, LTUI and LTNet to the window and boots the game — open
 * index.html and everything but online play works, no server needed.
 *
 * Under Node it stops before anything that needs a document and exports the
 * rules instead, so `node game.js` runs an online table on exactly the same
 * rulebook the browser is running. A local game and an online game cannot
 * drift apart, because there is only one copy of the rules.
 *
 *   open index.html      local play: house players, hot-seat for 2-4
 *   node game.js         online play at http://localhost:8080
 *   node game.js 3000    ... on another port
 * ========================================================================== */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(root, false);
    /* `node game.js` starts the table server; requiring it just gives the rules. */
    if (require.main === module) module.exports.startServer();
  } else {
    factory(root, true);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root, inBrowser) {
  'use strict';

/* ==========================================================================
 * Landlord's Table — data.js
 * Static game data: the 40 board spaces, colour groups, card decks, tokens.
 * Loaded in the browser as a plain script (window.LTData) and in Node via
 * require(). No game logic lives here — see engine.js for rules.
 * ========================================================================== */
  var LTData = (function () {
  'use strict';

  /* --- Colour groups ------------------------------------------------------
   * Each street belongs to a district. `hex` is the banding colour drawn on
   * the tile; `houseCost` is what one house costs in that district.
   */
  var GROUPS = {
    cinder:  { name: 'Cinder Row',    hex: '#7A4A2B', houseCost: 50 },
    tide:    { name: 'Tidewatch',     hex: '#5FB6D9', houseCost: 50 },
    lantern: { name: 'Lantern Ward',  hex: '#9B6FD1', houseCost: 100 },
    forge:   { name: 'Ironworks',     hex: '#E08A3C', houseCost: 100 },
    market:  { name: 'Highmarket',    hex: '#C0392B', houseCost: 150 },
    sunspire:{ name: 'Sunspire',      hex: '#E8C55A', houseCost: 150 },
    verdant: { name: 'Verdant Reach', hex: '#3FA372', houseCost: 200 },
    skyhold: { name: 'Skyhold',       hex: '#3B4FA8', houseCost: 200 }
  };

  /* Shorthand builders keep the table below readable. */
  function street(id, name, group, price, rents) {
    return {
      id: id, type: 'street', name: name, group: group, price: price,
      rent: rents,                       // [base, 1h, 2h, 3h, 4h, hotel]
      houseCost: GROUPS[group].houseCost,
      mortgage: Math.round(price / 2)
    };
  }
  function depot(id, name) {
    return { id: id, type: 'depot', name: name, group: 'caravan', price: 200, mortgage: 100 };
  }
  function works(id, name, icon) {
    return { id: id, type: 'works', name: name, group: 'guild', price: 150, mortgage: 75, icon: icon };
  }

  /* --- The 40 spaces, clockwise from the Gate ---------------------------- */
  var TILES = [
    { id: 0,  type: 'go',       name: 'The Gate',        blurb: 'Collect ' },
    street(1,  'Ashfall Lane',   'cinder',   60,  [2, 10, 30, 90, 160, 250]),
    { id: 2,  type: 'ledger',    name: 'Guild Ledger' },
    street(3,  'Ember Court',    'cinder',   60,  [4, 20, 60, 180, 320, 450]),
    { id: 4,  type: 'tax',       name: 'Crown Levy',     amount: 200 },
    depot(5,  'Northgate Depot'),
    street(6,  'Salt Quay',      'tide',    100,  [6, 30, 90, 270, 400, 550]),
    { id: 7,  type: 'fate',      name: 'Turn of Fate' },
    street(8,  'Gull Steps',     'tide',    100,  [6, 30, 90, 270, 400, 550]),
    street(9,  'Harbour Mews',   'tide',    120,  [8, 40, 100, 300, 450, 600]),
    { id: 10, type: 'jail',      name: "Debtor's Keep" },
    street(11, 'Candlewick Way', 'lantern', 140,  [10, 50, 150, 450, 625, 750]),
    works(12, 'Aqueduct Guild', 'water'),
    street(13, 'Moth Alley',     'lantern', 140,  [10, 50, 150, 450, 625, 750]),
    street(14, 'Glass Vigil',    'lantern', 160,  [12, 60, 180, 500, 700, 900]),
    depot(15, 'Stormrail Yard'),
    street(16, 'Forge Gate',     'forge',   180,  [14, 70, 200, 550, 750, 950]),
    { id: 17, type: 'ledger',    name: 'Guild Ledger' },
    street(18, 'Anvil Yard',     'forge',   180,  [14, 70, 200, 550, 750, 950]),
    street(19, 'Cinderstack',    'forge',   200,  [16, 80, 220, 600, 800, 1000]),
    { id: 20, type: 'commons',   name: 'The Commons' },
    street(21, 'Velvet Row',     'market',  220,  [18, 90, 250, 700, 875, 1050]),
    { id: 22, type: 'fate',      name: 'Turn of Fate' },
    street(23, 'Gilded Arch',    'market',  220,  [18, 90, 250, 700, 875, 1050]),
    street(24, 'Crown Bazaar',   'market',  240,  [20, 100, 300, 750, 925, 1100]),
    depot(25, 'Copper Line Halt'),
    street(26, 'Solace Terrace', 'sunspire',260,  [22, 110, 330, 800, 975, 1150]),
    street(27, 'Amber Spire',    'sunspire',260,  [22, 110, 330, 800, 975, 1150]),
    works(28, 'Aetherlight Works', 'spark'),
    street(29, 'Dawnhall',       'sunspire',280,  [24, 120, 360, 850, 1025, 1200]),
    { id: 30, type: 'warrant',   name: 'Warrant Issued' },
    street(31, 'Fernhollow',     'verdant', 300,  [26, 130, 390, 900, 1100, 1275]),
    street(32, 'Willow Span',    'verdant', 300,  [26, 130, 390, 900, 1100, 1275]),
    { id: 33, type: 'ledger',    name: 'Guild Ledger' },
    street(34, 'Greengate',      'verdant', 320,  [28, 150, 450, 1000, 1200, 1400]),
    depot(35, 'Skyferry Dock'),
    { id: 36, type: 'fate',      name: 'Turn of Fate' },
    street(37, 'Starfall Court', 'skyhold', 350,  [35, 175, 500, 1100, 1300, 1500]),
    { id: 38, type: 'tax',       name: 'Vanity Tithe',   amount: 100 },
    street(39, 'Obsidian Keep',  'skyhold', 400,  [50, 200, 600, 1400, 1700, 2000])
  ];

  /* --- Card decks ---------------------------------------------------------
   * effect kinds:
   *   money      : delta (positive = collect from bank, negative = pay bank)
   *   collectAll : amount from every other solvent player
   *   payAll     : amount to every other solvent player
   *   move       : to (tile id), passGo (bool)
   *   moveBack   : steps
   *   nearest    : 'depot' | 'works'  (pay double / 10x if owned)
   *   jail       : send to the Keep
   *   pardon     : keep a Writ of Pardon
   *   repairs    : perHouse, perHotel
   */
  var FATE = [
    { text: 'The road is clear. Ride to the Gate and collect 200.', effect: { kind: 'move', to: 0, passGo: true } },
    { text: 'A courier summons you to the Obsidian Keep.', effect: { kind: 'move', to: 39, passGo: true } },
    { text: 'Your barge is due at Skyferry Dock. Advance there.', effect: { kind: 'move', to: 35, passGo: true } },
    { text: 'Take the next caravan line. If owned, pay twice the toll.', effect: { kind: 'nearest', what: 'depot' } },
    { text: 'Lamplight fails. Advance to the nearest guild works and pay ten times the dice.', effect: { kind: 'nearest', what: 'works' } },
    { text: 'A patron settles an old debt. Collect 150.', effect: { kind: 'money', delta: 150 } },
    { text: 'Writ of Pardon. Keep it until you need it.', effect: { kind: 'pardon' } },
    { text: 'You misread a map and double back three spaces.', effect: { kind: 'moveBack', steps: 3 } },
    { text: 'The magistrate has questions. Go to the Debtor\'s Keep.', effect: { kind: 'jail' } },
    { text: 'Roof tax on every building you own: 25 per house, 100 per hotel.', effect: { kind: 'repairs', perHouse: 25, perHotel: 100 } },
    { text: 'A cartwheel snaps in the market. Pay 15.', effect: { kind: 'money', delta: -15 } },
    { text: 'Return to Ashfall Lane to settle a lease.', effect: { kind: 'move', to: 1, passGo: false } },
    { text: 'You are named Warden of the Table. Every other player pays you 50.', effect: { kind: 'collectAll', amount: 50 } },
    { text: 'A ledger error is found in your favour. Collect 200.', effect: { kind: 'money', delta: 200 } },
    { text: 'Guild dues come early. Pay 50.', effect: { kind: 'money', delta: -50 } },
    { text: 'The Crown Bazaar wants you. Advance to Crown Bazaar.', effect: { kind: 'move', to: 24, passGo: true } }
  ];

  var LEDGER = [
    { text: 'The Gate opens for you. Advance and collect 200.', effect: { kind: 'move', to: 0, passGo: true } },
    { text: 'A shipment sells well. Collect 200.', effect: { kind: 'money', delta: 200 } },
    { text: 'Physician\'s fee. Pay 50.', effect: { kind: 'money', delta: -50 } },
    { text: 'Bond matures. Collect 100.', effect: { kind: 'money', delta: 100 } },
    { text: 'Writ of Pardon. Keep it until you need it.', effect: { kind: 'pardon' } },
    { text: 'The magistrate reviews your books. Go to the Debtor\'s Keep.', effect: { kind: 'jail' } },
    { text: 'You host the guild feast. Pay each player 25.', effect: { kind: 'payAll', amount: 25 } },
    { text: 'Rents collected in your absence. Collect 75.', effect: { kind: 'money', delta: 75 } },
    { text: 'A tax refund reaches you at last. Collect 20.', effect: { kind: 'money', delta: 20 } },
    { text: 'Each other player owes you a name-day gift of 20.', effect: { kind: 'collectAll', amount: 20 } },
    { text: 'Wine cellar assessed. Pay 100.', effect: { kind: 'money', delta: -100 } },
    { text: 'School of masonry fees. Pay 50.', effect: { kind: 'money', delta: -50 } },
    { text: 'Salvage from a wreck. Collect 100.', effect: { kind: 'money', delta: 100 } },
    { text: 'You inherit a small holding. Collect 100.', effect: { kind: 'money', delta: 100 } },
    { text: 'Street repairs: 40 per house, 115 per hotel.', effect: { kind: 'repairs', perHouse: 40, perHotel: 115 } },
    { text: 'You win second prize at the harvest fair. Collect 10.', effect: { kind: 'money', delta: 10 } }
  ];

  /* --- Player identities -------------------------------------------------- */
  var TOKENS = [
    { key: 'seal',    label: 'Wax Seal',   glyph: '✦', color: '#E4B33F' },
    { key: 'anchor',  label: 'Anchor',     glyph: '⚓', color: '#4FB3A5' },
    { key: 'raven',   label: 'Raven',      glyph: '✜', color: '#C4576B' },
    { key: 'lantern', label: 'Lantern',    glyph: '❋', color: '#8E7BE0' }
  ];

  var CPU_NAMES = ['Marchetti', 'Vosk', 'Halloran', 'Ilse', 'Brannock', 'Quill', 'Adaire', 'Thorne'];

  /* Personalities nudge CPU valuations. buyBias > 1 means "buy more eagerly". */
  var PERSONALITIES = [
    { key: 'baron',    label: 'Baron',     buyBias: 1.25, reserve: 60,  buildBias: 1.2, tradeBias: 1.15, bailEager: 0.8 },
    { key: 'steward',  label: 'Steward',   buyBias: 0.85, reserve: 260, buildBias: 0.9, tradeBias: 0.9,  bailEager: 0.35 },
    { key: 'broker',   label: 'Broker',    buyBias: 1.0,  reserve: 150, buildBias: 1.0, tradeBias: 1.4,  bailEager: 0.55 },
    { key: 'gambler',  label: 'Gambler',   buyBias: 1.35, reserve: 20,  buildBias: 1.35, tradeBias: 1.0, bailEager: 0.9 }
  ];

  var RULES = {
    startCash: 1500,
    goSalary: 200,
    bail: 50,
    jailTile: 10,
    maxJailTurns: 3,
    houseSupply: 32,
    hotelSupply: 12,
    boardSize: 40
  };

  /* Convenience lookups built once. */
  var GROUP_MEMBERS = {};
  TILES.forEach(function (t) {
    if (t.type === 'street') {
      (GROUP_MEMBERS[t.group] = GROUP_MEMBERS[t.group] || []).push(t.id);
    }
  });
  GROUP_MEMBERS.caravan = TILES.filter(function (t) { return t.type === 'depot'; }).map(function (t) { return t.id; });
  GROUP_MEMBERS.guild = TILES.filter(function (t) { return t.type === 'works'; }).map(function (t) { return t.id; });

  return {
    GROUPS: GROUPS,
    TILES: TILES,
    FATE: FATE,
    LEDGER: LEDGER,
    TOKENS: TOKENS,
    CPU_NAMES: CPU_NAMES,
    PERSONALITIES: PERSONALITIES,
    RULES: RULES,
    GROUP_MEMBERS: GROUP_MEMBERS,
    isOwnable: function (tile) {
      return tile.type === 'street' || tile.type === 'depot' || tile.type === 'works';
    }
  };
  })();

/* ==========================================================================
 * Landlord's Table — engine.js
 *
 * The whole rulebook, written as a reducer over one serializable object.
 * Nothing here touches the DOM, the network, or the clock, so the same file
 * runs in the browser (local games) and in Node (the authoritative server).
 *
 *   var s = Engine.createGame([...seats]);
 *   var r = Engine.apply(s, playerId, { type: 'ROLL' });   // -> {ok, state, error}
 *
 * `apply` never mutates the state you pass in; it clones first. State is
 * plain JSON, so it can be shipped over a socket as-is.
 * ========================================================================== */
  var LTEngine = (function (Data) {
  'use strict';

  var TILES = Data.TILES;
  var RULES = Data.RULES;
  var GROUP_MEMBERS = Data.GROUP_MEMBERS;

  /* ---------------------------------------------------------------- utils */

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function player(state, id) {
    for (var i = 0; i < state.players.length; i++) if (state.players[i].id === id) return state.players[i];
    return null;
  }
  function current(state) { return state.players[state.current]; }
  function activePlayers(state) {
    return state.players.filter(function (p) { return !p.bankrupt; });
  }

  function log(state, text) {
    state.log.push({ n: state.log.length, text: text });
    if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
  }

  /* Ownership record for a tile, or null if nobody holds it. */
  function deed(state, tileId) { return state.owned[tileId] || null; }

  function ownsGroup(state, playerId, group) {
    var ids = GROUP_MEMBERS[group] || [];
    return ids.length > 0 && ids.every(function (id) {
      var d = deed(state, id);
      return d && d.owner === playerId;
    });
  }

  function countInGroup(state, playerId, group) {
    return (GROUP_MEMBERS[group] || []).filter(function (id) {
      var d = deed(state, id);
      return d && d.owner === playerId;
    }).length;
  }

  function groupHasBuildings(state, group) {
    return (GROUP_MEMBERS[group] || []).some(function (id) {
      var d = deed(state, id);
      return d && d.houses > 0;
    });
  }

  function propertiesOf(state, playerId) {
    return Object.keys(state.owned)
      .filter(function (k) { return state.owned[k].owner === playerId; })
      .map(Number)
      .sort(function (a, b) { return a - b; });
  }

  /* What a landing player owes the owner of `tileId`. */
  function rentFor(state, tileId, diceTotal, forceWorksMultiplier) {
    var tile = TILES[tileId];
    var d = deed(state, tileId);
    if (!d || d.mortgaged) return 0;

    if (tile.type === 'street') {
      if (d.houses > 0) return tile.rent[d.houses];
      return ownsGroup(state, d.owner, tile.group) ? tile.rent[0] * 2 : tile.rent[0];
    }
    if (tile.type === 'depot') {
      var n = countInGroup(state, d.owner, 'caravan');
      return n > 0 ? 25 * Math.pow(2, n - 1) : 0;
    }
    if (tile.type === 'works') {
      var mult = forceWorksMultiplier || (countInGroup(state, d.owner, 'guild') === 2 ? 10 : 4);
      return mult * diceTotal;
    }
    return 0;
  }

  /* Cash + everything they could raise by selling and mortgaging. */
  function netWorth(state, p) {
    var total = p.cash;
    propertiesOf(state, p.id).forEach(function (id) {
      var t = TILES[id], d = state.owned[id];
      if (!d.mortgaged) total += t.mortgage;
      if (d.houses > 0) total += d.houses * Math.round(t.houseCost / 2);
    });
    return total;
  }

  /* Same as netWorth but counting property at face value — used for scoring. */
  function scoreOf(state, p) {
    var total = p.cash;
    propertiesOf(state, p.id).forEach(function (id) {
      var t = TILES[id], d = state.owned[id];
      total += d.mortgaged ? Math.round(t.price / 2) : t.price;
      total += d.houses * t.houseCost;
    });
    return total;
  }

  /* ------------------------------------------------------------- creation */

  /**
   * seats: [{ name, isCPU, personality? }] — 2 to 4 entries.
   * options: { turnLimit: null | number of rounds }
   */
  function createGame(seats, options, rng) {
    rng = rng || Math.random;
    options = options || {};
    if (!seats || seats.length < 2 || seats.length > 4) throw new Error('Landlord\'s Table seats 2 to 4 players.');

    var state = {
      version: 1,
      phase: 'playing',
      settings: { turnLimit: options.turnLimit || null },
      players: seats.map(function (s, i) {
        return {
          id: s.id || 'p' + i,
          seat: i,
          name: s.name,
          isCPU: !!s.isCPU,
          personality: s.personality || Data.PERSONALITIES[i % Data.PERSONALITIES.length].key,
          token: Data.TOKENS[i].key,
          color: Data.TOKENS[i].color,
          cash: RULES.startCash,
          pos: 0,
          jailed: false,
          jailTurns: 0,
          pardons: 0,
          bankrupt: false,
          connected: true
        };
      }),
      current: 0,
      turnsTaken: 0,
      dice: null,
      doubles: 0,
      extraRoll: false,
      owned: {},
      bank: { houses: RULES.houseSupply, hotels: RULES.hotelSupply },
      pot: 0,
      step: 'roll',
      pending: null,
      lastCard: null,
      lastMove: null,
      winner: null,
      decks: {
        fate: shuffle(Data.FATE.map(function (_, i) { return i; }), rng),
        ledger: shuffle(Data.LEDGER.map(function (_, i) { return i; }), rng)
      },
      log: []
    };
    log(state, 'The table is set. ' + state.players[0].name + ' opens.');
    return state;
  }

  /* -------------------------------------------------------------- payment */

  /* Move cash between a player and another player or the bank.
   * Returns true if fully paid, false if it opened a debt. */
  function pay(state, fromId, toId, amount, reason) {
    var from = player(state, fromId);
    if (amount <= 0) return true;

    if (from.cash >= amount) {
      from.cash -= amount;
      if (toId) player(state, toId).cash += amount;
      else if (reason === 'tax' || reason === 'fee') state.pot += amount;
      return true;
    }

    /* Not enough on hand. The player whose turn it is gets to sort it out
     * themselves; anyone else is liquidated automatically so we never have to
     * interleave two players' decisions. */
    if (fromId === current(state).id) {
      state.pending = { kind: 'debt', debtor: fromId, creditor: toId || null, amount: amount, reason: reason || '' };
      state.step = 'settle';
      log(state, from.name + ' owes ' + money(amount) + ' and must raise it.');
      return false;
    }

    autoLiquidate(state, from, amount);
    if (from.cash >= amount) {
      from.cash -= amount;
      if (toId) player(state, toId).cash += amount;
      else state.pot += amount;
      log(state, from.name + ' liquidated holdings to pay ' + money(amount) + '.');
      return true;
    }
    bankrupt(state, from.id, toId || null);
    return false;
  }

  /* Sell buildings then mortgage until `target` cash is on hand. */
  function autoLiquidate(state, p, target) {
    var ids = propertiesOf(state, p.id);
    /* Sell buildings from the most-built tile down, respecting even-build. */
    var guard = 0;
    while (p.cash < target && guard++ < 200) {
      var best = null;
      ids.forEach(function (id) {
        var d = state.owned[id];
        if (d.houses > 0 && canSellHouse(state, p.id, id).ok) {
          if (!best || d.houses > state.owned[best].houses) best = id;
        }
      });
      if (best === null) break;
      doSellHouse(state, p, best);
    }
    guard = 0;
    while (p.cash < target && guard++ < 200) {
      var target2 = null;
      ids.forEach(function (id) {
        var d = state.owned[id];
        if (!d.mortgaged && d.houses === 0 && !groupHasBuildings(state, TILES[id].group)) {
          if (target2 === null || TILES[id].mortgage < TILES[target2].mortgage) target2 = id;
        }
      });
      if (target2 === null) break;
      state.owned[target2].mortgaged = true;
      p.cash += TILES[target2].mortgage;
    }
  }

  function money(n) { return '₡' + n.toLocaleString('en-US'); }

  /* ---------------------------------------------------------- bankruptcy */

  function bankrupt(state, debtorId, creditorId) {
    var debtor = player(state, debtorId);
    if (debtor.bankrupt) return;
    debtor.bankrupt = true;

    var creditor = creditorId ? player(state, creditorId) : null;
    var ids = propertiesOf(state, debtorId);

    ids.forEach(function (id) {
      var d = state.owned[id], t = TILES[id];
      if (d.houses > 0) {
        /* Buildings always go back to the bank; the creditor gets their value. */
        if (d.houses === 5) state.bank.hotels += 1; else state.bank.houses += d.houses;
        var refund = d.houses === 5 ? Math.round(t.houseCost * 5 / 2) : d.houses * Math.round(t.houseCost / 2);
        if (creditor) creditor.cash += refund;
        d.houses = 0;
      }
      if (creditor) d.owner = creditorId;
      else delete state.owned[id];
    });

    if (creditor) {
      creditor.cash += Math.max(0, debtor.cash);
      creditor.pardons += debtor.pardons;
      log(state, debtor.name + ' is ruined. Everything passes to ' + creditor.name + '.');
    } else {
      log(state, debtor.name + ' is ruined. The holdings return to the bank.');
    }
    debtor.cash = 0;
    debtor.pardons = 0;
    debtor.jailed = false;

    checkGameEnd(state);
  }

  function checkGameEnd(state) {
    var alive = activePlayers(state);
    if (alive.length <= 1) {
      state.phase = 'ended';
      state.step = 'over';
      state.pending = null;
      state.winner = alive.length ? alive[0].id : null;
      if (state.winner) log(state, alive[0].name + ' holds the table. Game over.');
      return true;
    }
    return false;
  }

  function endByScore(state) {
    var alive = activePlayers(state).slice().sort(function (a, b) { return scoreOf(state, b) - scoreOf(state, a); });
    state.phase = 'ended';
    state.step = 'over';
    state.pending = null;
    state.winner = alive[0].id;
    log(state, 'The clock runs out. ' + alive[0].name + ' finishes richest at ' + money(scoreOf(state, alive[0])) + '.');
  }

  /* -------------------------------------------------------------- movement */

  function advanceTo(state, p, target, passGo, kind) {
    var from = p.pos;
    if (passGo && target < from) {
      p.cash += RULES.goSalary;
      log(state, p.name + ' passes the Gate and collects ' + money(RULES.goSalary) + '.');
    }
    p.pos = target;
    state.lastMove = { player: p.id, from: from, to: target, kind: kind || 'walk' };
  }

  function sendToKeep(state, p) {
    var from = p.pos;
    p.pos = RULES.jailTile;
    p.jailed = true;
    p.jailTurns = 0;
    state.extraRoll = false;
    state.lastMove = { player: p.id, from: from, to: RULES.jailTile, kind: 'jump' };
    log(state, p.name + ' is locked in the Debtor\'s Keep.');
  }

  /* ---------------------------------------------------------------- cards */

  function drawCard(state, deckName, rng) {
    var deck = state.decks[deckName];
    if (!deck.length) {
      deck = state.decks[deckName] = shuffle((deckName === 'fate' ? Data.FATE : Data.LEDGER).map(function (_, i) { return i; }), rng);
    }
    var idx = deck.shift();
    deck.push(idx);
    return { index: idx, card: (deckName === 'fate' ? Data.FATE : Data.LEDGER)[idx], deck: deckName };
  }

  function applyCard(state, p, drawn, rng) {
    var e = drawn.card.effect;
    state.lastCard = { deck: drawn.deck, text: drawn.card.text };
    log(state, p.name + ' draws: ' + drawn.card.text);

    switch (e.kind) {
      case 'money':
        if (e.delta > 0) p.cash += e.delta;
        else pay(state, p.id, null, -e.delta, 'fee');
        return;

      case 'collectAll':
        activePlayers(state).forEach(function (o) {
          if (o.id !== p.id) pay(state, o.id, p.id, e.amount, 'card');
        });
        return;

      case 'payAll':
        activePlayers(state).forEach(function (o) {
          if (o.id !== p.id) pay(state, p.id, o.id, e.amount, 'card');
        });
        return;

      case 'pardon':
        p.pardons += 1;
        return;

      case 'jail':
        sendToKeep(state, p);
        return;

      case 'move':
        advanceTo(state, p, e.to, e.passGo, 'walk');
        resolveLanding(state, p, rng);
        return;

      case 'moveBack':
        advanceTo(state, p, (p.pos - e.steps + RULES.boardSize) % RULES.boardSize, false, 'walk');
        resolveLanding(state, p, rng);
        return;

      case 'nearest': {
        var wanted = e.what === 'depot' ? 'depot' : 'works';
        var step = p.pos;
        for (var i = 1; i <= RULES.boardSize; i++) {
          step = (p.pos + i) % RULES.boardSize;
          if (TILES[step].type === wanted) break;
        }
        var passed = step < p.pos;
        advanceTo(state, p, step, passed, 'walk');
        resolveLanding(state, p, rng, { doubleToll: wanted === 'depot', worksMultiplier: wanted === 'works' ? 10 : 0 });
        return;
      }

      case 'repairs': {
        var bill = 0;
        propertiesOf(state, p.id).forEach(function (id) {
          var d = state.owned[id];
          if (d.houses === 5) bill += e.perHotel;
          else bill += d.houses * e.perHouse;
        });
        if (bill > 0) pay(state, p.id, null, bill, 'fee');
        else log(state, p.name + ' owns no buildings — nothing to repair.');
        return;
      }
    }
  }

  /* -------------------------------------------------------------- landing */

  function resolveLanding(state, p, rng, mods) {
    mods = mods || {};
    var tile = TILES[p.pos];
    var diceTotal = state.dice ? state.dice[0] + state.dice[1] : 0;

    switch (tile.type) {
      case 'go':
        log(state, p.name + ' rests at the Gate.');
        break;

      case 'jail':
        if (!p.jailed) log(state, p.name + ' looks in on the Keep. Just visiting.');
        break;

      case 'commons':
        if (state.pot > 0) {
          log(state, p.name + ' sweeps the Commons pot: ' + money(state.pot) + '.');
          p.cash += state.pot;
          state.pot = 0;
        } else {
          log(state, p.name + ' finds the Commons empty.');
        }
        break;

      case 'warrant':
        sendToKeep(state, p);
        break;

      case 'tax':
        log(state, p.name + ' owes the ' + tile.name + ': ' + money(tile.amount) + '.');
        pay(state, p.id, null, tile.amount, 'tax');
        break;

      case 'fate':
      case 'ledger':
        applyCard(state, p, drawCard(state, tile.type === 'fate' ? 'fate' : 'ledger', rng), rng);
        break;

      case 'street':
      case 'depot':
      case 'works': {
        var d = deed(state, p.pos);
        if (!d) {
          state.pending = { kind: 'buy', tile: p.pos, price: tile.price };
          state.step = 'buy';
          return;
        }
        if (d.owner === p.id) {
          log(state, p.name + ' rests on their own ' + tile.name + '.');
          return;
        }
        if (d.mortgaged) {
          log(state, tile.name + ' is mortgaged. No rent is owed.');
          return;
        }
        var owner = player(state, d.owner);
        if (owner.bankrupt) return;
        var rent = rentFor(state, p.pos, diceTotal, mods.worksMultiplier || 0);
        if (mods.doubleToll) rent *= 2;
        log(state, p.name + ' pays ' + owner.name + ' ' + money(rent) + ' for ' + tile.name + '.');
        pay(state, p.id, owner.id, rent, 'rent');
        return;
      }
    }
  }

  /* After anything resolves, work out what the current player does next. */
  function conclude(state) {
    if (state.phase === 'ended') return;
    if (state.pending) return;                 // still owe a decision
    var p = current(state);
    if (p.bankrupt) { state.step = 'end'; return; }
    if (state.extraRoll && !p.jailed) {
      state.extraRoll = false;
      state.step = 'roll';
      log(state, 'Doubles — ' + p.name + ' rolls again.');
    } else {
      state.extraRoll = false;
      state.step = 'end';
    }
  }

  /* ---------------------------------------------------------- build rules */

  function canBuild(state, playerId, tileId) {
    var t = TILES[tileId], d = deed(state, tileId), p = player(state, playerId);
    if (!t || t.type !== 'street') return no('Only district streets can be built on.');
    if (!d || d.owner !== playerId) return no('You do not hold that deed.');
    if (d.mortgaged) return no('Lift the mortgage first.');
    if (!ownsGroup(state, playerId, t.group)) return no('You need the whole ' + Data.GROUPS[t.group].name + ' district.');
    var ids = GROUP_MEMBERS[t.group];
    if (ids.some(function (id) { return state.owned[id].mortgaged; })) return no('A street in this district is mortgaged.');
    if (d.houses >= 5) return no('That street is fully built.');
    var min = Math.min.apply(null, ids.map(function (id) { return state.owned[id].houses; }));
    if (d.houses > min) return no('Build evenly across the district.');
    if (d.houses === 4) { if (state.bank.hotels < 1) return no('The bank has no hotels left.'); }
    else if (state.bank.houses < 1) return no('The bank has no houses left.');
    if (p.cash < t.houseCost) return no('You need ' + money(t.houseCost) + '.');
    return { ok: true, cost: t.houseCost };
  }

  function canSellHouse(state, playerId, tileId) {
    var t = TILES[tileId], d = deed(state, tileId);
    if (!t || t.type !== 'street') return no('Nothing to sell there.');
    if (!d || d.owner !== playerId) return no('You do not hold that deed.');
    if (d.houses <= 0) return no('No buildings on that street.');
    var ids = GROUP_MEMBERS[t.group];
    var max = Math.max.apply(null, ids.map(function (id) { return state.owned[id].houses; }));
    if (d.houses < max) return no('Sell evenly across the district.');
    if (d.houses === 5 && state.bank.houses < 4) return no('The bank has no houses to break the hotel into.');
    return { ok: true, refund: d.houses === 5 ? Math.round(t.houseCost * 5 / 2) : Math.round(t.houseCost / 2) };
  }

  function doSellHouse(state, p, tileId) {
    var t = TILES[tileId], d = state.owned[tileId];
    if (d.houses === 5) {
      state.bank.hotels += 1;
      state.bank.houses -= 4;
      d.houses = 4;
      p.cash += Math.round(t.houseCost * 5 / 2);
    } else {
      state.bank.houses += 1;
      d.houses -= 1;
      p.cash += Math.round(t.houseCost / 2);
    }
  }

  function no(msg) { return { ok: false, error: msg }; }

  /* ----------------------------------------------------------- turn order */

  function nextTurn(state) {
    if (state.phase === 'ended') return;
    state.turnsTaken += 1;

    if (state.settings.turnLimit) {
      var rounds = Math.floor(state.turnsTaken / state.players.length);
      if (rounds >= state.settings.turnLimit) { endByScore(state); return; }
    }

    var n = state.players.length;
    for (var i = 1; i <= n; i++) {
      var idx = (state.current + i) % n;
      if (!state.players[idx].bankrupt) {
        state.current = idx;
        break;
      }
    }
    var p = current(state);
    state.dice = null;
    state.doubles = 0;
    state.extraRoll = false;
    state.lastCard = null;
    state.step = 'roll';
    log(state, '— ' + p.name + '\'s turn —');
  }

  /* ------------------------------------------------------------- the roll */

  function doRoll(state, p, rng) {
    var d1 = 1 + Math.floor(rng() * 6);
    var d2 = 1 + Math.floor(rng() * 6);
    state.dice = [d1, d2];
    var total = d1 + d2, isDouble = d1 === d2;
    log(state, p.name + ' rolls ' + d1 + ' and ' + d2 + '.');

    if (p.jailed) {
      if (isDouble) {
        p.jailed = false;
        p.jailTurns = 0;
        log(state, 'Doubles! ' + p.name + ' walks free.');
        advanceTo(state, p, (p.pos + total) % RULES.boardSize, true, 'walk');
        resolveLanding(state, p, rng);
      } else {
        p.jailTurns += 1;
        if (p.jailTurns >= RULES.maxJailTurns) {
          log(state, p.name + ' has served three turns and pays the ' + money(RULES.bail) + ' fine.');
          p.jailed = false;
          p.jailTurns = 0;
          if (pay(state, p.id, null, RULES.bail, 'fee')) {
            advanceTo(state, p, (p.pos + total) % RULES.boardSize, true, 'walk');
            resolveLanding(state, p, rng);
          }
        } else {
          log(state, p.name + ' stays in the Keep.');
        }
      }
      conclude(state);
      return;
    }

    state.doubles = isDouble ? state.doubles + 1 : 0;
    if (state.doubles === 3) {
      log(state, 'Three doubles running — the watch takes ' + p.name + ' in.');
      sendToKeep(state, p);
      conclude(state);
      return;
    }

    state.extraRoll = isDouble;
    advanceTo(state, p, (p.pos + total) % RULES.boardSize, true, 'walk');
    resolveLanding(state, p, rng);
    conclude(state);
  }

  /* ---------------------------------------------------------------- trade */

  function tradeIsValid(state, offer) {
    var from = player(state, offer.from), to = player(state, offer.to);
    if (!from || !to || from.bankrupt || to.bankrupt || from.id === to.id) return no('That trade has no partner.');
    if (from.cash < (offer.giveCash || 0)) return no('You do not have that much cash.');
    if (to.cash < (offer.getCash || 0)) return no('They do not have that much cash.');
    if ((offer.givePardons || 0) > from.pardons) return no('You do not hold that many writs.');
    if ((offer.getPardons || 0) > to.pardons) return no('They do not hold that many writs.');

    var bad = null;
    (offer.giveTiles || []).forEach(function (id) {
      var d = deed(state, id);
      if (!d || d.owner !== from.id) bad = 'You do not hold every deed you offered.';
      else if (d.houses > 0 || groupHasBuildings(state, TILES[id].group)) bad = 'Sell the buildings in that district first.';
    });
    (offer.getTiles || []).forEach(function (id) {
      var d = deed(state, id);
      if (!d || d.owner !== to.id) bad = 'They do not hold every deed you asked for.';
      else if (d.houses > 0 || groupHasBuildings(state, TILES[id].group)) bad = 'Their district has buildings on it.';
    });
    if (bad) return no(bad);

    var nothing = !(offer.giveTiles || []).length && !(offer.getTiles || []).length &&
      !(offer.giveCash || 0) && !(offer.getCash || 0) && !(offer.givePardons || 0) && !(offer.getPardons || 0);
    if (nothing) return no('An empty offer is not a trade.');
    return { ok: true };
  }

  function settleTrade(state, offer) {
    var from = player(state, offer.from), to = player(state, offer.to);
    from.cash -= (offer.giveCash || 0); to.cash += (offer.giveCash || 0);
    to.cash -= (offer.getCash || 0);   from.cash += (offer.getCash || 0);
    from.pardons -= (offer.givePardons || 0); to.pardons += (offer.givePardons || 0);
    to.pardons -= (offer.getPardons || 0);    from.pardons += (offer.getPardons || 0);
    (offer.giveTiles || []).forEach(function (id) { state.owned[id].owner = to.id; });
    (offer.getTiles || []).forEach(function (id) { state.owned[id].owner = from.id; });
    log(state, from.name + ' and ' + to.name + ' shake on a trade.');
  }

  /* --------------------------------------------------------------- reducer */

  var MANAGE = { BUILD: 1, SELL_HOUSE: 1, MORTGAGE: 1, UNMORTGAGE: 1 };

  /**
   * Apply one action. Returns { ok, state, error }.
   * `state` is a new object on success and the original on failure.
   */
  function apply(inState, playerId, action, rng) {
    rng = rng || Math.random;
    var state = clone(inState);
    var p = player(state, playerId);

    if (!p) return fail(inState, 'No such player at this table.');
    if (state.phase !== 'playing') return fail(inState, 'The game is over.');
    if (p.bankrupt) return fail(inState, 'You are out of the game.');

    var isTurn = current(state).id === playerId;

    /* Responding to a trade is the one thing you do off-turn. */
    if (action.type === 'RESPOND_TRADE') {
      var offer = state.pending && state.pending.kind === 'trade' ? state.pending.offer : null;
      if (!offer) return fail(inState, 'There is no offer on the table.');
      if (offer.to !== playerId) return fail(inState, 'That offer is not addressed to you.');
      if (action.accept) {
        var v = tradeIsValid(state, offer);
        if (!v.ok) { state.pending = null; conclude(state); log(state, 'The offer lapsed: ' + v.error); return { ok: true, state: state }; }
        settleTrade(state, offer);
      } else {
        log(state, player(state, offer.to).name + ' declines the offer.');
      }
      state.pending = null;
      state.step = state.stepBeforeTrade || 'roll';
      delete state.stepBeforeTrade;
      conclude(state);
      return { ok: true, state: state };
    }

    if (!isTurn) return fail(inState, 'Wait for your turn.');

    /* While a debt is open the only legal moves are raising money, paying,
     * or giving up. */
    if (state.step === 'settle' && !MANAGE[action.type] && action.type !== 'PAY_DEBT' && action.type !== 'BANKRUPT') {
      return fail(inState, 'Settle your debt first.');
    }
    /* While an offer is out, the proposer waits. */
    if (state.pending && state.pending.kind === 'trade') return fail(inState, 'Wait for an answer to your offer.');

    switch (action.type) {

      case 'ROLL': {
        if (state.step !== 'roll') return fail(inState, 'Not the moment to roll.');
        doRoll(state, p, rng);
        return { ok: true, state: state };
      }

      case 'PAY_BAIL': {
        if (!p.jailed) return fail(inState, 'You are not in the Keep.');
        if (state.step !== 'roll') return fail(inState, 'Not the moment for that.');
        if (p.cash < RULES.bail) return fail(inState, 'You cannot cover the fine.');
        p.cash -= RULES.bail;
        state.pot += RULES.bail;
        p.jailed = false;
        p.jailTurns = 0;
        log(state, p.name + ' pays the ' + money(RULES.bail) + ' fine and steps out.');
        return { ok: true, state: state };
      }

      case 'USE_PARDON': {
        if (!p.jailed) return fail(inState, 'You are not in the Keep.');
        if (p.pardons < 1) return fail(inState, 'You hold no writ of pardon.');
        p.pardons -= 1;
        p.jailed = false;
        p.jailTurns = 0;
        log(state, p.name + ' presents a Writ of Pardon and walks out.');
        return { ok: true, state: state };
      }

      case 'BUY': {
        if (state.step !== 'buy' || !state.pending || state.pending.kind !== 'buy') return fail(inState, 'Nothing is for sale.');
        var tid = state.pending.tile, tile = TILES[tid];
        if (p.cash < tile.price) return fail(inState, 'You cannot afford ' + tile.name + '.');
        p.cash -= tile.price;
        state.owned[tid] = { owner: p.id, houses: 0, mortgaged: false };
        log(state, p.name + ' buys ' + tile.name + ' for ' + money(tile.price) + '.');
        state.pending = null;
        conclude(state);
        return { ok: true, state: state };
      }

      case 'DECLINE': {
        if (state.step !== 'buy' || !state.pending || state.pending.kind !== 'buy') return fail(inState, 'Nothing is for sale.');
        log(state, p.name + ' passes on ' + TILES[state.pending.tile].name + '.');
        state.pending = null;
        conclude(state);
        return { ok: true, state: state };
      }

      case 'BUILD': {
        var cb = canBuild(state, p.id, action.tile);
        if (!cb.ok) return fail(inState, cb.error);
        var bt = TILES[action.tile], bd = state.owned[action.tile];
        p.cash -= bt.houseCost;
        if (bd.houses === 4) { bd.houses = 5; state.bank.hotels -= 1; state.bank.houses += 4; }
        else { bd.houses += 1; state.bank.houses -= 1; }
        log(state, p.name + (bd.houses === 5 ? ' raises a hotel on ' : ' builds on ') + bt.name + '.');
        return { ok: true, state: state };
      }

      case 'SELL_HOUSE': {
        var cs = canSellHouse(state, p.id, action.tile);
        if (!cs.ok) return fail(inState, cs.error);
        doSellHouse(state, p, action.tile);
        log(state, p.name + ' sells a building on ' + TILES[action.tile].name + '.');
        return { ok: true, state: state };
      }

      case 'MORTGAGE': {
        var md = deed(state, action.tile);
        if (!md || md.owner !== p.id) return fail(inState, 'You do not hold that deed.');
        if (md.mortgaged) return fail(inState, 'Already mortgaged.');
        if (md.houses > 0 || groupHasBuildings(state, TILES[action.tile].group)) return fail(inState, 'Sell the district\'s buildings first.');
        md.mortgaged = true;
        p.cash += TILES[action.tile].mortgage;
        log(state, p.name + ' mortgages ' + TILES[action.tile].name + ' for ' + money(TILES[action.tile].mortgage) + '.');
        return { ok: true, state: state };
      }

      case 'UNMORTGAGE': {
        var ud = deed(state, action.tile);
        if (!ud || ud.owner !== p.id) return fail(inState, 'You do not hold that deed.');
        if (!ud.mortgaged) return fail(inState, 'That deed is clear.');
        var cost = Math.ceil(TILES[action.tile].mortgage * 1.1);
        if (p.cash < cost) return fail(inState, 'Lifting it costs ' + money(cost) + '.');
        p.cash -= cost;
        ud.mortgaged = false;
        log(state, p.name + ' lifts the mortgage on ' + TILES[action.tile].name + '.');
        return { ok: true, state: state };
      }

      case 'OFFER_TRADE': {
        if (state.step === 'settle') return fail(inState, 'Settle your debt first.');
        if (state.pending) return fail(inState, 'Finish the current decision first.');
        var off = {
          from: p.id, to: action.to,
          giveTiles: action.giveTiles || [], getTiles: action.getTiles || [],
          giveCash: Math.max(0, action.giveCash | 0), getCash: Math.max(0, action.getCash | 0),
          givePardons: Math.max(0, action.givePardons | 0), getPardons: Math.max(0, action.getPardons | 0)
        };
        var tv = tradeIsValid(state, off);
        if (!tv.ok) return fail(inState, tv.error);
        state.stepBeforeTrade = state.step;
        state.pending = { kind: 'trade', offer: off };
        state.step = 'trade';
        log(state, p.name + ' puts an offer to ' + player(state, off.to).name + '.');
        return { ok: true, state: state };
      }

      case 'PAY_DEBT': {
        if (state.step !== 'settle' || !state.pending || state.pending.kind !== 'debt') return fail(inState, 'You owe nothing.');
        var debt = state.pending;
        if (p.cash < debt.amount) return fail(inState, 'You still need ' + money(debt.amount - p.cash) + '.');
        p.cash -= debt.amount;
        if (debt.creditor) player(state, debt.creditor).cash += debt.amount;
        else if (debt.reason === 'tax' || debt.reason === 'fee') state.pot += debt.amount;
        log(state, p.name + ' settles ' + money(debt.amount) + '.');
        state.pending = null;
        state.step = 'end';
        conclude(state);
        return { ok: true, state: state };
      }

      case 'BANKRUPT': {
        if (state.step !== 'settle' || !state.pending || state.pending.kind !== 'debt') return fail(inState, 'You owe nothing.');
        var dd = state.pending;
        state.pending = null;
        bankrupt(state, p.id, dd.creditor);
        if (state.phase === 'playing') nextTurn(state);
        return { ok: true, state: state };
      }

      case 'END_TURN': {
        if (state.step !== 'end') return fail(inState, 'You still have something to do.');
        nextTurn(state);
        return { ok: true, state: state };
      }
    }
    return fail(inState, 'Unknown action.');
  }

  function fail(state, error) { return { ok: false, state: state, error: error }; }

  /* What is this player allowed to do right now? Used by the UI to enable
   * buttons and by the CPU to pick a move. */
  function legalActions(state, playerId) {
    var out = [];
    if (state.phase !== 'playing') return out;
    var p = player(state, playerId);
    if (!p || p.bankrupt) return out;

    if (state.pending && state.pending.kind === 'trade') {
      if (state.pending.offer.to === playerId) out.push('RESPOND_TRADE');
      return out;
    }
    if (current(state).id !== playerId) return out;

    if (state.step === 'settle') {
      out.push('BANKRUPT');
      if (p.cash >= state.pending.amount) out.push('PAY_DEBT');
      out.push('MANAGE');
      return out;
    }
    if (state.step === 'roll') {
      out.push('ROLL');
      if (p.jailed && p.cash >= RULES.bail) out.push('PAY_BAIL');
      if (p.jailed && p.pardons > 0) out.push('USE_PARDON');
      if (!p.jailed) { out.push('MANAGE'); out.push('OFFER_TRADE'); }
      return out;
    }
    if (state.step === 'buy') {
      if (p.cash >= state.pending.price) out.push('BUY');
      out.push('DECLINE');
      return out;
    }
    if (state.step === 'end') {
      out.push('END_TURN');
      out.push('MANAGE');
      out.push('OFFER_TRADE');
      return out;
    }
    return out;
  }

  return {
    createGame: createGame,
    apply: apply,
    legalActions: legalActions,
    /* selectors shared with the UI and the CPU */
    player: player,
    current: current,
    activePlayers: activePlayers,
    propertiesOf: propertiesOf,
    ownsGroup: ownsGroup,
    countInGroup: countInGroup,
    groupHasBuildings: groupHasBuildings,
    deed: deed,
    rentFor: rentFor,
    netWorth: netWorth,
    scoreOf: scoreOf,
    canBuild: canBuild,
    canSellHouse: canSellHouse,
    money: money,
    clone: clone
  };
  })(LTData);

/* ==========================================================================
 * Landlord's Table — ai.js
 *
 * CPU opponents. `decide(state, playerId)` returns exactly one action for the
 * bot to take right now, or null if it has nothing to do. The caller loops
 * until it gets a turn-advancing action, so building three houses is three
 * calls. Runs in the browser and in Node.
 *
 * Trades are valued with a portfolio score rather than tile-by-tile, because
 * the thing that actually matters in this game is concentration: eight deeds
 * spread across eight districts are worth far less than six that finish two.
 * Scoring whole portfolios is what lets bots find two-way swaps that leave
 * both sides better off — without it, four cautious bots simply hoard and the
 * game never ends.
 *
 * Each bot has a personality (see data.js PERSONALITIES) shifting how eagerly
 * it buys, how much cash it holds back, how keen it is to build, and how
 * often it opens trade talks.
 * ========================================================================== */
  var LTAI = (function (Data, Engine) {
  'use strict';

  var TILES = Data.TILES;
  var GROUP_MEMBERS = Data.GROUP_MEMBERS;

  function persona(p) {
    for (var i = 0; i < Data.PERSONALITIES.length; i++) {
      if (Data.PERSONALITIES[i].key === p.personality) return Data.PERSONALITIES[i];
    }
    return Data.PERSONALITIES[0];
  }

  /* Share of ownable tiles still unclaimed — a rough game clock. */
  function openMarket(state) {
    var ownable = TILES.filter(Data.isOwnable).length;
    return (ownable - Object.keys(state.owned).length) / ownable;
  }

  /* ------------------------------------------------------- portfolio score */

  /**
   * What this player's deeds are worth to them, in cash-ish units.
   * `overrides` is an optional { tileId: ownerId } map describing a
   * hypothetical world — that is how trades get evaluated.
   */
  function portfolio(state, playerId, overrides) {
    var byGroup = {};
    Object.keys(state.owned).forEach(function (key) {
      var d = state.owned[key];
      var owner = (overrides && Object.prototype.hasOwnProperty.call(overrides, key)) ? overrides[key] : d.owner;
      if (owner !== playerId) return;
      var t = TILES[Number(key)];
      var v = t.price * (d.mortgaged ? 0.55 : 1) + (d.houses || 0) * (t.houseCost || 0) * 0.9;
      var g = byGroup[t.group] || (byGroup[t.group] = { sum: 0, count: 0 });
      g.sum += v;
      g.count += 1;
    });

    var total = 0;
    Object.keys(byGroup).forEach(function (g) {
      var size = (GROUP_MEMBERS[g] || []).length || 1;
      var e = byGroup[g];
      /* A finished district is worth far more than the sum of its deeds. */
      var mult = e.count >= size ? 2.6 : 1 + 0.55 * (e.count / size);
      total += e.sum * mult;
    });
    return Math.round(total);
  }

  function overridesFor(offer) {
    var o = {};
    (offer.giveTiles || []).forEach(function (id) { o[String(id)] = offer.to; });
    (offer.getTiles || []).forEach(function (id) { o[String(id)] = offer.from; });
    return o;
  }

  /** Net swing an offer produces for each side, in cash-ish units. */
  function evaluateOffer(state, offer) {
    var ov = overridesFor(offer);
    var cash = (offer.giveCash || 0) - (offer.getCash || 0);   // net cash from proposer to responder
    var pardons = (offer.givePardons || 0) - (offer.getPardons || 0);
    var swing = cash + pardons * 60;
    return {
      proposer: portfolio(state, offer.from, ov) - portfolio(state, offer.from) - swing,
      responder: portfolio(state, offer.to, ov) - portfolio(state, offer.to) + swing
    };
  }

  /* How much a deed is worth buying at sticker price. */
  function appetite(state, playerId, tileId) {
    var tile = TILES[tileId];
    var score = 1;

    if (tile.type === 'street') {
      var ids = GROUP_MEMBERS[tile.group];
      var mine = 0, theirs = 0;
      ids.forEach(function (id) {
        var d = Engine.deed(state, id);
        if (!d || id === tileId) return;
        if (d.owner === playerId) mine++; else theirs++;
      });
      if (mine === ids.length - 1) score += 1.6;      // completes the district
      else score += 0.4 * mine;
      if (theirs > 0) score += 0.15;                  // deny them the set
    } else if (tile.type === 'depot') {
      score += 0.35 * Engine.countInGroup(state, playerId, 'caravan') + 0.25;
    } else if (tile.type === 'works') {
      score += 0.45 * Engine.countInGroup(state, playerId, 'guild');
    }
    score += openMarket(state) * 0.5;                 // land grab early
    return score;
  }

  /* --------------------------------------------------- single decisions */

  function decideBuy(state, p) {
    var tile = TILES[state.pending.tile];
    var per = persona(p);
    var want = appetite(state, p.id, state.pending.tile) * per.buyBias;
    var after = p.cash - tile.price;
    if (after < 0) return { type: 'DECLINE' };

    var reserve = per.reserve;
    if (want >= 2.2) reserve = Math.round(reserve * 0.25);
    else if (want >= 1.6) reserve = Math.round(reserve * 0.6);
    return after >= reserve ? { type: 'BUY' } : { type: 'DECLINE' };
  }

  function decideJail(state, p) {
    var per = persona(p);
    var wantOut = openMarket(state) > 0.35 || per.bailEager > 0.75;
    if (wantOut && p.pardons > 0) return { type: 'USE_PARDON' };
    if (wantOut && p.cash >= Data.RULES.bail + per.reserve * 0.5) return { type: 'PAY_BAIL' };
    if (p.jailTurns >= 2 && p.pardons > 0) return { type: 'USE_PARDON' };
    return { type: 'ROLL' };
  }

  /* Cheapest legal build the bot can afford while keeping a working float.
   * Buildings are the only real source of pressure, so the float kept back for
   * building is much thinner than the one kept for speculative buying. */
  function findBuild(state, p) {
    var per = persona(p);
    var floor = Math.max(40, Math.round(per.reserve * 0.45 / per.buildBias));
    var best = null;
    Engine.propertiesOf(state, p.id).forEach(function (id) {
      var c = Engine.canBuild(state, p.id, id);
      if (!c.ok) return;
      if (p.cash - c.cost < floor) return;
      if (!best || c.cost < best.cost) best = { tile: id, cost: c.cost };
    });
    return best ? { type: 'BUILD', tile: best.tile } : null;
  }

  /* Deeds this player can legally put into a trade right now. */
  function tradableTiles(state, playerId) {
    return Engine.propertiesOf(state, playerId).filter(function (id) {
      return !Engine.groupHasBuildings(state, TILES[id].group);
    });
  }

  /**
   * Look for a deal. Tries every one-for-one swap and every straight purchase
   * against every opponent, keeps the one that helps this bot most while still
   * looking good enough that the other side should say yes.
   */
  function findTrade(state, p, rng) {
    var per = persona(p);
    if (rng() > 0.35 * per.tradeBias) return null;

    var mine = tradableTiles(state, p.id);
    var best = null;

    Engine.activePlayers(state).forEach(function (other) {
      if (other.id === p.id) return;
      var theirs = tradableTiles(state, other.id);
      if (!theirs.length) return;

      /* What the other side needs to see before it agrees, roughly. */
      var theirBar = Math.max(30, Math.round(portfolio(state, other.id) * 0.05));
      var spendable = Math.max(0, p.cash - Math.round(per.reserve * 0.5));

      theirs.forEach(function (want) {
        var candidates = mine.map(function (give) { return [give]; });
        candidates.push([]);                        // cash-only offer

        candidates.forEach(function (giveList) {
          var offer = {
            from: p.id, to: other.id,
            getTiles: [want], giveTiles: giveList,
            giveCash: 0, getCash: 0, givePardons: 0, getPardons: 0
          };
          var e = evaluateOffer(state, offer);
          if (e.proposer <= 0) return;

          /* Sweeten with cash until the other side is comfortably ahead. */
          var need = theirBar * 1.25 - e.responder;
          var sweetener = 0;
          if (need > 0) {
            sweetener = Math.ceil(need);
            if (sweetener > spendable) return;
            if (sweetener >= e.proposer) return;    // not worth it to us
            offer.giveCash = sweetener;
          }
          var gain = e.proposer - sweetener;
          if (gain <= 0) return;
          if (!best || gain > best.gain) best = { gain: gain, offer: offer };
        });
      });
    });

    if (!best) return null;
    var o = best.offer;
    return {
      type: 'OFFER_TRADE', to: o.to,
      getTiles: o.getTiles, giveTiles: o.giveTiles,
      giveCash: o.giveCash, getCash: o.getCash
    };
  }

  function decideTradeResponse(state, p) {
    var offer = state.pending.offer;
    if (p.cash - (offer.getCash || 0) < 0) return { type: 'RESPOND_TRADE', accept: false };

    var per = persona(p);
    var e = evaluateOffer(state, offer);
    var bar = Math.max(25, Math.round(portfolio(state, p.id) * 0.04)) / per.tradeBias;

    /* Take the deal only if it helps, and not if it hands a rival a much
     * bigger jump than it gives us. */
    var accept = e.responder >= bar && e.responder >= 0.6 * e.proposer;
    return { type: 'RESPOND_TRADE', accept: accept };
  }

  function decideSettle(state, p) {
    if (p.cash >= state.pending.amount) return { type: 'PAY_DEBT' };

    /* Sell buildings first — cheapest thing to give up. */
    var sell = null;
    Engine.propertiesOf(state, p.id).forEach(function (id) {
      var c = Engine.canSellHouse(state, p.id, id);
      if (c.ok && (sell === null || Engine.deed(state, id).houses > Engine.deed(state, sell).houses)) sell = id;
    });
    if (sell !== null) return { type: 'SELL_HOUSE', tile: sell };

    /* Then mortgage, smallest useful deed first. */
    var mort = null;
    Engine.propertiesOf(state, p.id).forEach(function (id) {
      var d = Engine.deed(state, id);
      if (d.mortgaged || d.houses > 0) return;
      if (Engine.groupHasBuildings(state, TILES[id].group)) return;
      if (mort === null || TILES[id].mortgage < TILES[mort].mortgage) mort = id;
    });
    if (mort !== null) return { type: 'MORTGAGE', tile: mort };

    return { type: 'BANKRUPT' };
  }

  /**
   * One decision for the bot, or null if it is not this bot's move.
   * `manageBudget` is how many housekeeping actions it may still take this
   * turn; the caller decrements it so a bot cannot build forever.
   */
  function decide(state, playerId, opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var manageBudget = opts.manageBudget === undefined ? 6 : opts.manageBudget;
    var p = Engine.player(state, playerId);
    if (!p || p.bankrupt || state.phase !== 'playing') return null;

    if (state.pending && state.pending.kind === 'trade') {
      return state.pending.offer.to === playerId ? decideTradeResponse(state, p) : null;
    }
    if (Engine.current(state).id !== playerId) return null;

    switch (state.step) {
      case 'settle': return decideSettle(state, p);
      case 'buy':    return decideBuy(state, p);

      case 'roll': {
        if (p.jailed) return decideJail(state, p);
        if (manageBudget > 0) {
          var b = findBuild(state, p);
          if (b) return b;
          var t = findTrade(state, p, rng);
          if (t) return t;
        }
        return { type: 'ROLL' };
      }

      case 'end': {
        if (manageBudget > 0) {
          var b2 = findBuild(state, p);
          if (b2) return b2;
        }
        return { type: 'END_TURN' };
      }
    }
    return null;
  }

  /* Actions that hand control onward — the driver stops looping on these. */
  function isTurnAdvancing(action) {
    return !!action && (action.type === 'ROLL' || action.type === 'END_TURN' ||
      action.type === 'BANKRUPT' || action.type === 'OFFER_TRADE' ||
      action.type === 'RESPOND_TRADE');
  }

  return {
    decide: decide,
    isTurnAdvancing: isTurnAdvancing,
    appetite: appetite,
    portfolio: portfolio,
    evaluateOffer: evaluateOffer
  };
  })(LTData, LTEngine);

  /* Node stops here — everything below needs a document. */
  if (!inBrowser || typeof window === 'undefined' || !window.document) {
/* ==========================================================================
 * Landlord's Table — server.js
 *
 *   node server.js [port]        (default 8080)
 *
 * Serves the game files and runs online tables. No npm dependencies: the
 * WebSocket handshake and framing are implemented here against RFC 6455 so
 * the whole thing runs on a stock Node install.
 *
 * The server is authoritative. Clients send intents; the server validates
 * them through the same engine.js the single-player game uses, then
 * broadcasts the whole state. State is small enough that shipping all of it
 * is simpler and safer than diffing, and it makes reconnects trivial.
 * ========================================================================== */
  function startServer(portArg) {


const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const Data = LTData, Engine = LTEngine, AI = LTAI;

const PORT = Number(portArg) || Number(process.argv[2]) || Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/* ============================ static files ============================== */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function serveFile(req, res) {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  const full = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!full.startsWith(ROOT)) { res.writeHead(403).end('Forbidden'); return; }

  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    res.end(buf);
  });
}

/* ========================= WebSocket plumbing =========================== */

function encodeFrame(opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeUInt32BE(Math.floor(len / 4294967296), 2);
    header.writeUInt32BE(len >>> 0, 6);
  }
  header[0] = 0x80 | opcode;                     // FIN + opcode
  return Buffer.concat([header, payload]);
}

/**
 * Pull whole frames out of a buffer. Returns the frames found and whatever
 * bytes are left over for the next chunk of TCP data.
 */
function readFrames(buf) {
  const frames = [];
  let off = 0;

  while (true) {
    if (buf.length - off < 2) break;
    const b0 = buf[off], b1 = buf[off + 1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let cursor = off + 2;

    if (len === 126) {
      if (buf.length - cursor < 2) break;
      len = buf.readUInt16BE(cursor); cursor += 2;
    } else if (len === 127) {
      if (buf.length - cursor < 8) break;
      const hi = buf.readUInt32BE(cursor), lo = buf.readUInt32BE(cursor + 4);
      len = hi * 4294967296 + lo;
      cursor += 8;
    }

    let mask = null;
    if (masked) {
      if (buf.length - cursor < 4) break;
      mask = buf.slice(cursor, cursor + 4);
      cursor += 4;
    }
    if (buf.length - cursor < len) break;

    const payload = Buffer.from(buf.slice(cursor, cursor + len));
    if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];

    frames.push({ fin, opcode, payload });
    off = cursor + len;
  }
  return { frames, rest: buf.slice(off) };
}

/* One connected browser. */
class Conn {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.frag = null;
    this.alive = true;
    this.room = null;
    this.seatId = null;
    this.onMessage = () => {};
    this.onClose = () => {};

    socket.on('data', (chunk) => this.feed(chunk));
    socket.on('close', () => this.die());
    socket.on('error', () => this.die());
    socket.setTimeout(0);
    socket.setNoDelay(true);
  }

  feed(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    /* A runaway client should not be able to eat the server's memory. */
    if (this.buffer.length > 4 * 1024 * 1024) { this.close(1009); return; }

    const { frames, rest } = readFrames(this.buffer);
    this.buffer = rest;

    for (const f of frames) {
      if (f.opcode === 0x8) { this.close(1000); return; }
      if (f.opcode === 0x9) { this.raw(0xA, f.payload); continue; }   // ping -> pong
      if (f.opcode === 0xA) continue;                                  // pong

      if (f.opcode === 0x0) {
        if (!this.frag) continue;
        this.frag.chunks.push(f.payload);
      } else {
        this.frag = { opcode: f.opcode, chunks: [f.payload] };
      }
      if (!f.fin) continue;

      const full = Buffer.concat(this.frag.chunks);
      const opcode = this.frag.opcode;
      this.frag = null;
      if (opcode !== 0x1) continue;                                    // text only

      let msg;
      try { msg = JSON.parse(full.toString('utf8')); } catch (e) { continue; }
      try { this.onMessage(msg); } catch (e) { console.error('handler error', e); }
    }
  }

  raw(opcode, payload) {
    if (!this.alive) return;
    try { this.socket.write(encodeFrame(opcode, payload)); } catch (e) { this.die(); }
  }

  send(obj) { this.raw(0x1, Buffer.from(JSON.stringify(obj), 'utf8')); }

  close(code) {
    if (!this.alive) return;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code || 1000, 0);
    this.raw(0x8, payload);
    try { this.socket.end(); } catch (e) {}
    this.die();
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    try { this.socket.destroy(); } catch (e) {}
    this.onClose();
  }
}

/* ============================== rooms =================================== */

const rooms = new Map();
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I or O — they read as 1 and 0

function newCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < 5; i++) code += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
  } while (rooms.has(code));
  return code;
}

function makeRoom(maxSeats) {
  const room = {
    code: newCode(),
    maxSeats: Math.max(2, Math.min(4, maxSeats || 4)),
    seats: [],            // { id, name, token, conn, ready, connected, isCPU }
    hostId: null,
    state: null,
    timer: null,
    cpuBudget: { turn: -1, left: 6 },
    lastTouched: Date.now()
  };
  rooms.set(room.code, room);
  return room;
}

function lobbyView(room) {
  const seats = [];
  for (let i = 0; i < room.maxSeats; i++) {
    const s = room.seats[i];
    if (!s) { seats.push({ open: true }); continue; }
    seats.push({
      open: false, id: s.id, name: s.name,
      ready: s.ready, connected: s.connected,
      host: s.id === room.hostId
    });
  }
  return { code: room.code, seats, hostId: room.hostId, started: !!room.state };
}

function broadcast(room, msg) {
  room.seats.forEach((s) => { if (s && s.conn && s.conn.alive) s.conn.send(msg); });
}

function pushLobby(room) { broadcast(room, { t: 'lobby', lobby: lobbyView(room) }); }
function pushState(room) {
  if (!room.state) return;
  broadcast(room, { t: 'state', state: room.state });
}

function seatOf(room, id) { return room.seats.find((s) => s && s.id === id) || null; }

/* --- the house players, driven server-side ------------------------------ */

function actorOf(state) {
  if (!state || state.phase !== 'playing') return null;
  if (state.pending && state.pending.kind === 'trade') return state.pending.offer.to;
  return Engine.current(state).id;
}

/* A seat is machine-driven if it was never taken, or if its player walked
 * away mid-game. Either way the table keeps moving. */
function isMachine(room, playerId) {
  const p = Engine.player(room.state, playerId);
  if (!p) return false;
  if (p.isCPU) return true;
  const seat = seatOf(room, playerId);
  return !seat || !seat.connected;
}

function advance(room) {
  clearTimeout(room.timer);
  if (!room.state || room.state.phase !== 'playing') return;

  const actor = actorOf(room.state);
  if (!actor || !isMachine(room, actor)) return;

  if (room.cpuBudget.turn !== room.state.turnsTaken) {
    room.cpuBudget = { turn: room.state.turnsTaken, left: 6 };
  }
  const action = AI.decide(room.state, actor, { manageBudget: room.cpuBudget.left });
  if (!action) return;
  if (action.type !== 'ROLL' && action.type !== 'END_TURN') room.cpuBudget.left -= 1;

  const beat = action.type === 'ROLL' ? 900 : 650;
  room.timer = setTimeout(() => {
    let r = Engine.apply(room.state, actor, action);
    if (!r.ok) {
      const legal = Engine.legalActions(room.state, actor);
      const fb = legal.includes('END_TURN') ? { type: 'END_TURN' }
        : legal.includes('DECLINE') ? { type: 'DECLINE' }
        : legal.includes('ROLL') ? { type: 'ROLL' } : null;
      if (!fb) return;
      r = Engine.apply(room.state, actor, fb);
      if (!r.ok) return;
    }
    room.state = r.state;
    room.lastTouched = Date.now();
    pushState(room);
    advance(room);
  }, beat);
}

function startGame(room, turnLimit) {
  const seats = [];
  for (let i = 0; i < room.maxSeats; i++) {
    const s = room.seats[i];
    if (s) seats.push({ id: s.id, name: s.name, isCPU: false });
    else {
      const id = 'p' + i;
      seats.push({ id, name: Data.CPU_NAMES[i % Data.CPU_NAMES.length], isCPU: true });
    }
  }
  seats.forEach((s, i) => { s.personality = Data.PERSONALITIES[(i + crypto.randomInt(4)) % Data.PERSONALITIES.length].key; });

  room.state = Engine.createGame(seats, { turnLimit: turnLimit || null });
  room.cpuBudget = { turn: -1, left: 6 };
  pushState(room);
  advance(room);
}

/* --- message handling --------------------------------------------------- */

function handle(conn, msg) {
  switch (msg.t) {

    case 'host': {
      const room = makeRoom(msg.seats);
      const seat = attach(room, conn, msg.name, 0);
      room.hostId = seat.id;
      conn.send({ t: 'joined', you: seat.id, token: seat.token, name: seat.name, lobby: lobbyView(room) });
      pushLobby(room);
      return;
    }

    case 'join': {
      const room = rooms.get(String(msg.code || '').toUpperCase());
      if (!room) return conn.send({ t: 'error', message: 'No table with that code.' });

      /* Coming back to a seat we already hold? */
      if (msg.token) {
        const seat = room.seats.find((s) => s && s.token === msg.token);
        if (seat) {
          if (seat.conn && seat.conn !== conn && seat.conn.alive) seat.conn.close(1000);
          seat.conn = conn;
          seat.connected = true;
          conn.room = room;
          conn.seatId = seat.id;
          if (room.state) {
            const p = Engine.player(room.state, seat.id);
            if (p) p.away = false;
          }
          conn.send({ t: 'joined', you: seat.id, token: seat.token, name: seat.name, lobby: lobbyView(room) });
          if (room.state) { pushState(room); advance(room); }
          else pushLobby(room);
          broadcast(room, { t: 'note', message: seat.name + ' is back at the table.' });
          return;
        }
      }

      if (room.state) return conn.send({ t: 'error', message: 'That game has already started.' });
      const index = firstOpenSeat(room);
      if (index === -1) return conn.send({ t: 'error', message: 'That table is full.' });

      const seat = attach(room, conn, msg.name, index);
      conn.send({ t: 'joined', you: seat.id, token: seat.token, name: seat.name, lobby: lobbyView(room) });
      pushLobby(room);
      return;
    }

    case 'ready': {
      const room = conn.room;
      if (!room) return;
      const seat = seatOf(room, conn.seatId);
      if (!seat) return;
      seat.ready = !seat.ready;
      pushLobby(room);
      return;
    }

    case 'start': {
      const room = conn.room;
      if (!room || room.state) return;
      if (conn.seatId !== room.hostId) return conn.send({ t: 'error', message: 'Only the host can begin.' });
      startGame(room, msg.turnLimit);
      return;
    }

    case 'action': {
      const room = conn.room;
      if (!room || !room.state) return;
      const r = Engine.apply(room.state, conn.seatId, msg.action || {});
      if (!r.ok) return conn.send({ t: 'error', message: r.error });
      room.state = r.state;
      room.lastTouched = Date.now();
      pushState(room);
      advance(room);
      return;
    }
  }
}

function firstOpenSeat(room) {
  for (let i = 0; i < room.maxSeats; i++) if (!room.seats[i]) return i;
  return -1;
}

function attach(room, conn, name, index) {
  const seat = {
    id: 'p' + index,
    name: String(name || 'Guest').slice(0, 14),
    token: crypto.randomBytes(12).toString('hex'),
    conn,
    ready: false,
    connected: true
  };
  room.seats[index] = seat;
  conn.room = room;
  conn.seatId = seat.id;
  room.lastTouched = Date.now();
  return seat;
}

function detach(conn) {
  const room = conn.room;
  if (!room) return;
  const seat = seatOf(room, conn.seatId);
  if (!seat || seat.conn !== conn) return;

  seat.conn = null;
  seat.connected = false;

  if (room.state) {
    const p = Engine.player(room.state, seat.id);
    if (p && !p.bankrupt) {
      p.away = true;
      broadcast(room, { t: 'note', message: seat.name + ' dropped out — the house is playing their hand.' });
    }
    pushState(room);
    advance(room);                       // keep the table moving
  } else {
    /* Nobody has started yet, so free the seat for someone else. */
    const index = room.seats.indexOf(seat);
    room.seats[index] = undefined;
    if (room.hostId === seat.id) {
      const next = room.seats.find((s) => s);
      room.hostId = next ? next.id : null;
    }
    pushLobby(room);
  }

  if (!room.seats.some((s) => s && s.connected)) room.lastTouched = Date.now();
}

/* Rooms nobody has touched in an hour are dropped. */
setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    const anyone = room.seats.some((s) => s && s.connected);
    if (!anyone && room.lastTouched < cutoff) {
      clearTimeout(room.timer);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000).unref();

/* ============================== wiring ================================== */

const server = http.createServer(serveFile);

server.on('upgrade', (req, socket) => {
  if (req.headers.upgrade !== 'websocket') { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }

  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );

  const conn = new Conn(socket);
  conn.onMessage = (msg) => handle(conn, msg);
  conn.onClose = () => detach(conn);
});

server.listen(PORT, () => {
  console.log("Landlord's Table is open at http://localhost:" + PORT);
});

    return server;
  }

    return {
      Data: LTData, Engine: LTEngine, AI: LTAI,
      LTData: LTData, LTEngine: LTEngine, LTAI: LTAI,
      startServer: startServer
    };
  }

  window.LTData = LTData;
  window.LTEngine = LTEngine;
  window.LTAI = LTAI;

/* ==========================================================================
 * Landlord's Table — net.js
 *
 * Thin WebSocket client. It knows nothing about the rules: it ships intents
 * up and hands whole states back down. Reconnects on its own and replays the
 * saved seat token so a dropped player lands back in their own chair.
 * ========================================================================== */
(function (root) {
  'use strict';

  var sock = null;
  var listeners = {};
  var wanted = false;        // true while we intend to stay connected
  var retries = 0;
  var lastHello = null;      // the join/host message to replay on reconnect

  function serverUrl() {
    if (location.protocol === 'file:') return null;
    var scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return scheme + '//' + location.host + '/ws';
  }

  function available() { return !!serverUrl(); }

  function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }
  function emit(type, payload) { (listeners[type] || []).forEach(function (fn) { fn(payload); }); }

  function connect() {
    var url = serverUrl();
    if (!url) { emit('error', { message: 'Open the game through the game server to play online.' }); return; }
    wanted = true;
    try {
      sock = new WebSocket(url);
    } catch (e) {
      emit('error', { message: 'Could not reach the table server.' });
      return;
    }

    sock.addEventListener('open', function () {
      retries = 0;
      emit('open');
      if (lastHello) send(lastHello);
    });

    sock.addEventListener('message', function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      /* Once we hold a seat, any reconnect should claim that seat back
       * rather than opening a new table or taking a fresh chair. */
      if (msg.t === 'joined' && msg.token) {
        lastHello = { t: 'join', code: msg.lobby.code, name: msg.name, token: msg.token };
      }
      emit(msg.t, msg);
      emit('*', msg);
    });

    sock.addEventListener('close', function () {
      sock = null;
      if (!wanted) return;
      emit('dropped');
      retries += 1;
      if (retries > 8) { emit('error', { message: 'Lost the table and could not get back in.' }); return; }
      setTimeout(connect, Math.min(600 * retries, 4000));
    });

    sock.addEventListener('error', function () { /* close handles retry */ });
  }

  function send(msg) {
    if (msg.t === 'host' || msg.t === 'join') lastHello = msg;
    if (!sock || sock.readyState !== 1) return false;
    sock.send(JSON.stringify(msg));
    return true;
  }

  function close() {
    wanted = false;
    lastHello = null;
    listeners = {};
    if (sock) { try { sock.close(); } catch (e) {} }
    sock = null;
  }

  root.LTNet = {
    connect: connect,
    send: send,
    on: on,
    close: close,
    available: available,
    isOpen: function () { return !!sock && sock.readyState === 1; }
  };
})(window);

/* ==========================================================================
 * Landlord's Table — ui.js
 *
 * Everything that touches the DOM. The UI never decides rules; it renders a
 * state object and reports the player's intent back through `onAction`.
 *
 *   UI.init({ onAction, onQuit });
 *   await UI.apply(state, { controls: Set(playerIds) });
 *
 * `apply` calls are queued, so a burst of states from the server animates in
 * order instead of on top of itself.
 * ========================================================================== */
(function (root) {
  'use strict';

  var Data = root.LTData;
  var Engine = root.LTEngine;

  var TILES = Data.TILES;
  var GROUPS = Data.GROUPS;

  var el = {};
  var tileEls = [];
  var tokenEls = {};
  var handlers = {};
  var rendered = { dice: null, positions: {}, cardKey: null, cash: {}, logLen: 0 };
  var queue = Promise.resolve();
  var state = null;
  var ctx = { controls: {} };

  var reduceMotion = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(id) { return document.getElementById(id); }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduceMotion ? 0 : ms); }); }
  function money(n) { return '₡' + Math.round(n).toLocaleString('en-US'); }

  /* ------------------------------------------------------------ board build */

  /* Which edge of the board a space sits on, and where in the 11x11 grid. */
  function placement(pos) {
    if (pos === 0)  return { row: 11, col: 11, side: 'corner' };
    if (pos < 10)   return { row: 11, col: 11 - pos, side: 'bottom' };
    if (pos === 10) return { row: 11, col: 1, side: 'corner' };
    if (pos < 20)   return { row: 11 - (pos - 10), col: 1, side: 'left' };
    if (pos === 20) return { row: 1, col: 1, side: 'corner' };
    if (pos < 30)   return { row: 1, col: 1 + (pos - 20), side: 'top' };
    if (pos === 30) return { row: 1, col: 11, side: 'corner' };
    return { row: 1 + (pos - 30), col: 11, side: 'right' };
  }

  var CORNER_GLYPH = { go: '❯', jail: '⛓', commons: '❖', warrant: '⚖' };
  var TILE_GLYPH = { fate: '✧', ledger: '✎', tax: '⚜', depot: '⛭', works: '☰' };

  function buildBoard() {
    var board = el.board;
    for (var pos = 0; pos < 40; pos++) {
      var t = TILES[pos];
      var p = placement(pos);
      var node = make('div', 'tile side-' + p.side + ' tile-' + t.type);
      node.style.gridRow = p.row;
      node.style.gridColumn = p.col;
      node.dataset.pos = pos;
      if (p.side === 'corner') node.classList.add('tile-corner');

      var band = make('div', 'tile-band');
      if (t.type === 'street') band.style.setProperty('--band', GROUPS[t.group].hex);
      node.appendChild(band);

      var body = make('div', 'tile-body');
      if (p.side === 'corner') {
        body.appendChild(make('div', 'tile-glyph', CORNER_GLYPH[t.type] || '◆'));
        body.appendChild(make('div', 'tile-name', t.name));
      } else if (t.type === 'street') {
        body.appendChild(make('div', 'tile-name', t.name));
        body.appendChild(make('div', 'tile-price', money(t.price)));
      } else {
        body.appendChild(make('div', 'tile-glyph', TILE_GLYPH[t.type] || '◆'));
        body.appendChild(make('div', 'tile-name', t.name));
        if (t.price) body.appendChild(make('div', 'tile-price', money(t.price)));
        if (t.amount) body.appendChild(make('div', 'tile-price', 'Pay ' + money(t.amount)));
      }
      node.appendChild(body);
      node.appendChild(make('div', 'tile-builds'));
      node.appendChild(make('div', 'tile-flag'));

      if (Data.isOwnable(t)) {
        node.classList.add('is-clickable');
        node.tabIndex = 0;
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', t.name + ', ' + money(t.price));
        node.addEventListener('click', function (e) { showDeedCard(Number(e.currentTarget.dataset.pos)); });
        node.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDeedCard(Number(e.currentTarget.dataset.pos)); }
        });
      }
      board.appendChild(node);
      tileEls[pos] = node;
    }
  }

  function buildTokens(s) {
    el.tokens.innerHTML = '';
    tokenEls = {};
    s.players.forEach(function (p, i) {
      var tok = make('div', 'token');
      tok.style.setProperty('--tone', p.color);
      tok.textContent = tokenGlyph(p.token);
      tok.title = p.name;
      el.tokens.appendChild(tok);
      tokenEls[p.id] = tok;
      var a = anchor(p.pos, i);
      tok.style.transform = 'translate(' + a.x + 'px,' + a.y + 'px)';
      rendered.positions[p.id] = p.pos;
    });
  }

  function tokenGlyph(key) {
    for (var i = 0; i < Data.TOKENS.length; i++) if (Data.TOKENS[i].key === key) return Data.TOKENS[i].glyph;
    return '●';
  }

  /* Pixel centre of a space, nudged so four tokens on one space stay legible. */
  function anchor(pos, seat) {
    var tile = tileEls[pos].getBoundingClientRect();
    var board = el.board.getBoundingClientRect();
    var ox = Math.min(8, tile.width * 0.22) * (seat % 2 ? 1 : -1);
    var oy = Math.min(8, tile.height * 0.22) * (seat < 2 ? -1 : 1);
    return {
      x: tile.left - board.left + tile.width / 2 + ox,
      y: tile.top - board.top + tile.height / 2 + oy
    };
  }

  /* ------------------------------------------------------------- animation */

  async function moveToken(p, seat, from, to, kind) {
    var tok = tokenEls[p.id];
    if (!tok) return;
    var stops = [];

    if (kind === 'jump' || reduceMotion) {
      stops = [to];
    } else {
      var steps = (to - from + 40) % 40;
      if (steps === 0) stops = [to];
      else for (var i = 1; i <= steps; i++) stops.push((from + i) % 40);
    }

    var curr = anchor(from, seat);
    for (var s = 0; s < stops.length; s++) {
      var next = anchor(stops[s], seat);
      var mid = { x: (curr.x + next.x) / 2, y: (curr.y + next.y) / 2 - 15 };
      var dur = reduceMotion ? 1 : (stops.length > 8 ? 95 : 135);
      if (typeof tok.animate === 'function') {
        var anim = tok.animate([
          { transform: 'translate(' + curr.x + 'px,' + curr.y + 'px)' },
          { transform: 'translate(' + mid.x + 'px,' + mid.y + 'px) scale(1.14)', offset: 0.5 },
          { transform: 'translate(' + next.x + 'px,' + next.y + 'px)' }
        ], { duration: dur, easing: 'ease-in-out' });
        await anim.finished.catch(function () {});
      }
      tok.style.transform = 'translate(' + next.x + 'px,' + next.y + 'px)';
      curr = next;
    }
    tileEls[to].classList.remove('is-landed');
    void tileEls[to].offsetWidth;
    tileEls[to].classList.add('is-landed');
  }

  var PIPS = {
    1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]
  };
  function paintDie(node, value) {
    node.innerHTML = '';
    var on = PIPS[value] || [];
    for (var i = 0; i < 9; i++) {
      var cell = make('i');
      if (on.indexOf(i) === -1) cell.style.visibility = 'hidden';
      node.appendChild(cell);
    }
  }

  async function rollDice(values) {
    var d1 = el.die1, d2 = el.die2;
    d1.classList.add('is-rolling'); d2.classList.add('is-rolling');
    if (!reduceMotion) {
      for (var i = 0; i < 7; i++) {
        paintDie(d1, 1 + Math.floor(Math.random() * 6));
        paintDie(d2, 1 + Math.floor(Math.random() * 6));
        await wait(70);
      }
    }
    d1.classList.remove('is-rolling'); d2.classList.remove('is-rolling');
    paintDie(d1, values[0]); paintDie(d2, values[1]);
  }

  var cardTimer = null;
  function showCard(card) {
    var deck = card.deck === 'fate' ? el.deckFate : el.deckLedger;
    deck.classList.remove('is-drawing');
    void deck.offsetWidth;
    deck.classList.add('is-drawing');

    el.drawnKind.textContent = card.deck === 'fate' ? 'Turn of Fate' : 'Guild Ledger';
    el.drawnText.textContent = card.text;
    el.drawnCard.hidden = false;
    clearTimeout(cardTimer);
    cardTimer = setTimeout(hideCard, 4200);
  }
  function hideCard() { el.drawnCard.hidden = true; clearTimeout(cardTimer); }

  /* -------------------------------------------------------------- rendering */

  function renderTiles(s) {
    for (var pos = 0; pos < 40; pos++) {
      var node = tileEls[pos];
      var d = s.owned[pos];
      node.classList.toggle('is-owned', !!d);
      node.classList.toggle('is-mortgaged', !!(d && d.mortgaged));
      var flag = node.querySelector('.tile-flag');
      flag.style.setProperty('--owner', d ? Engine.player(s, d.owner).color : 'transparent');

      var builds = node.querySelector('.tile-builds');
      var want = d ? d.houses : 0;
      if (Number(builds.dataset.n || 0) !== want) {
        builds.dataset.n = want;
        builds.innerHTML = '';
        if (want === 5) builds.appendChild(make('span', 'pip-hotel'));
        else for (var h = 0; h < want; h++) builds.appendChild(make('span', 'pip-house'));
      }
    }
  }

  function renderRoster(s) {
    el.roster.innerHTML = '';
    s.players.forEach(function (p) {
      var card = make('div', 'player-card');
      card.style.setProperty('--player', p.color);
      if (Engine.current(s).id === p.id && s.phase === 'playing') card.classList.add('is-turn');
      if (p.bankrupt) card.classList.add('is-out');

      var mark = make('div', 'player-mark', tokenGlyph(p.token));
      card.appendChild(mark);
      card.appendChild(make('div', 'player-name', p.name));

      var bits = [];
      if (p.bankrupt) bits.push('Out');
      else {
        if (p.isCPU) bits.push('House');
        else if (ctx.controls[p.id]) bits.push('You');
        if (p.away) bits.push('Away');
        if (p.jailed) bits.push('In the Keep');
        if (p.pardons) bits.push(p.pardons + ' writ' + (p.pardons > 1 ? 's' : ''));
      }
      card.appendChild(make('div', 'player-meta', bits.join(' · ') || '—'));

      var cash = make('div', 'player-cash', money(p.cash));
      var before = rendered.cash[p.id];
      if (before !== undefined && before !== p.cash && !p.bankrupt) {
        cash.classList.add(p.cash > before ? 'is-up' : 'is-down');
      }
      rendered.cash[p.id] = p.cash;
      card.appendChild(cash);

      var strip = make('div', 'deed-strip');
      Engine.propertiesOf(s, p.id).forEach(function (id) {
        var t = TILES[id];
        var chip = make('span', 'deed-chip');
        if (t.type === 'street') {
          chip.style.setProperty('--band', GROUPS[t.group].hex);
          if (Engine.ownsGroup(s, p.id, t.group)) chip.classList.add('is-set');
        } else {
          chip.classList.add(t.type === 'depot' ? 'is-depot' : 'is-works');
        }
        if (s.owned[id].mortgaged) chip.classList.add('is-mortgaged');
        chip.title = t.name;
        strip.appendChild(chip);
      });
      card.appendChild(strip);
      el.roster.appendChild(card);
    });
  }

  function renderLog(s) {
    if (rendered.logLen > s.log.length) { el.log.innerHTML = ''; rendered.logLen = 0; }
    for (var i = rendered.logLen; i < s.log.length; i++) {
      var li = make('li', s.log[i].text.indexOf('—') === 0 ? 'is-turnmark' : '', s.log[i].text);
      el.log.appendChild(li);
    }
    rendered.logLen = s.log.length;
    while (el.log.children.length > 120) el.log.removeChild(el.log.firstChild);
    el.log.scrollTop = el.log.scrollHeight;
  }

  function renderBanner(s) {
    var p = Engine.current(s);
    if (s.phase !== 'playing') {
      el.banner.innerHTML = '';
      el.banner.appendChild(make('span', '', 'The game is finished'));
      return;
    }
    var mine = !!ctx.controls[p.id];
    var waitingOn = s.pending && s.pending.kind === 'trade' ? Engine.player(s, s.pending.offer.to) : null;

    el.banner.innerHTML = '';
    el.banner.appendChild(document.createTextNode(waitingOn ? waitingOn.name + ' is weighing an offer' : (mine ? 'Your turn, ' + p.name : p.name + ' to play')));
    var sub = make('span', 'sub', describeStep(s, p, mine));
    el.banner.appendChild(sub);
  }

  function describeStep(s, p, mine) {
    if (s.pending && s.pending.kind === 'trade') return 'Nothing moves until the offer is answered.';
    switch (s.step) {
      case 'roll': return p.jailed ? 'In the Keep — roll doubles, pay the fine, or use a writ.' : (mine ? 'Roll when you are ready.' : 'Waiting on the dice.');
      case 'buy': return TILES[s.pending.tile].name + ' is unclaimed at ' + money(s.pending.price) + '.';
      case 'settle': return 'Owes ' + money(s.pending.amount) + '. Sell or mortgage to cover it.';
      case 'end': return mine ? 'Build, trade, or end the turn.' : 'Finishing up.';
      default: return '';
    }
  }

  function renderActions(s) {
    el.actions.innerHTML = '';
    if (s.phase !== 'playing') {
      addAction('Show the final table', 'btn-primary btn-wide', function () { showGameOver(s); });
      return;
    }

    var actor = (s.pending && s.pending.kind === 'trade') ? s.pending.offer.to : Engine.current(s).id;
    if (!ctx.controls[actor]) {
      var who = Engine.player(s, actor);
      var waitBtn = addAction(who.name + ' is thinking…', 'btn-quiet btn-wide', null);
      waitBtn.disabled = true;
      return;
    }

    var legal = Engine.legalActions(s, actor);
    var me = Engine.player(s, actor);
    var has = function (k) { return legal.indexOf(k) !== -1; };

    if (has('ROLL')) {
      addAction(me.jailed ? 'Roll for doubles' : 'Roll the dice', 'btn-primary btn-wide', function () { fire({ type: 'ROLL' }); });
    }
    if (has('PAY_BAIL')) addAction('Pay the ' + money(Data.RULES.bail) + ' fine', '', function () { fire({ type: 'PAY_BAIL' }); });
    if (has('USE_PARDON')) addAction('Use a writ of pardon', '', function () { fire({ type: 'USE_PARDON' }); });

    if (has('BUY')) {
      addAction('Buy ' + TILES[s.pending.tile].name + ' — ' + money(s.pending.price), 'btn-primary btn-wide', function () { fire({ type: 'BUY' }); });
    }
    if (has('DECLINE')) addAction('Leave it unclaimed', 'btn-wide', function () { fire({ type: 'DECLINE' }); });

    if (has('PAY_DEBT')) addAction('Pay ' + money(s.pending.amount), 'btn-primary btn-wide', function () { fire({ type: 'PAY_DEBT' }); });
    if (has('BANKRUPT')) addAction('Concede the game', 'btn-danger', function () { confirmConcede(s); });

    if (has('END_TURN')) addAction('End turn', 'btn-primary btn-wide', function () { fire({ type: 'END_TURN' }); });
    if (has('MANAGE')) addAction('Manage deeds', '', function () { showManage(s, actor); });
    if (has('OFFER_TRADE')) addAction('Propose a trade', '', function () { showTradeBuilder(s, actor); });
  }

  function addAction(label, cls, fn) {
    var b = make('button', 'btn ' + (cls || ''), label);
    if (fn) b.addEventListener('click', fn);
    el.actions.appendChild(b);
    return b;
  }

  function fire(action) {
    if (handlers.onAction) handlers.onAction(action);
  }

  /* ------------------------------------------------------------------ apply */

  function apply(next, context) {
    queue = queue.then(function () { return doApply(next, context); }).catch(function (e) {
      console.error('render failed', e);
    });
    return queue;
  }

  async function doApply(next, context) {
    var first = !state;
    state = next;
    if (context) ctx = context;

    if (first) { buildTokens(state); rendered.dice = null; }

    /* dice */
    if (state.dice && (!rendered.dice || rendered.dice[0] !== state.dice[0] || rendered.dice[1] !== state.dice[1])) {
      rendered.dice = state.dice.slice();
      el.trayCaption.textContent = state.dice[0] + ' + ' + state.dice[1] + ' = ' + (state.dice[0] + state.dice[1]) +
        (state.dice[0] === state.dice[1] ? ' · doubles' : '');
      await rollDice(state.dice);
    } else if (!state.dice) {
      rendered.dice = null;
      el.trayCaption.textContent = state.phase === 'playing' ? 'Waiting on the dice' : 'The game is over';
    }

    /* tokens */
    for (var i = 0; i < state.players.length; i++) {
      var p = state.players[i];
      var was = rendered.positions[p.id];
      if (was === undefined) { rendered.positions[p.id] = p.pos; continue; }
      if (was !== p.pos) {
        var kind = (state.lastMove && state.lastMove.player === p.id) ? state.lastMove.kind : 'jump';
        await moveToken(p, i, was, p.pos, kind);
        rendered.positions[p.id] = p.pos;
      }
      tokenEls[p.id].classList.toggle('is-out', p.bankrupt);
      tokenEls[p.id].classList.toggle('is-jailed', p.jailed);
      tokenEls[p.id].classList.toggle('is-active', state.phase === 'playing' && Engine.current(state).id === p.id);
    }

    /* card */
    var key = state.lastCard ? state.lastCard.deck + '|' + state.lastCard.text + '|' + state.log.length : null;
    if (key !== rendered.cardKey) {
      rendered.cardKey = key;
      if (state.lastCard) showCard(state.lastCard); else hideCard();
    }

    el.potValue.textContent = money(state.pot);
    renderTiles(state);
    renderRoster(state);
    renderBanner(state);
    renderActions(state);
    renderLog(state);

    /* A trade aimed at someone sitting here needs an answer straight away. */
    if (state.pending && state.pending.kind === 'trade' && ctx.controls[state.pending.offer.to]) {
      showTradeResponse(state);
    }
    if (state.phase === 'ended' && !modalOpen()) showGameOver(state);
  }

  /* ------------------------------------------------------------------ modals */

  function modalOpen() { return !el.modalRoot.hidden; }

  function openModal(build) {
    el.modalRoot.innerHTML = '';
    var box = make('div', 'modal');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    build(box, closeModal);
    el.modalRoot.appendChild(box);
    el.modalRoot.hidden = false;
    var focusable = box.querySelector('button, input, [tabindex]');
    if (focusable) focusable.focus();
  }
  function closeModal() {
    el.modalRoot.hidden = true;
    el.modalRoot.innerHTML = '';
  }

  function foot(box, buttons) {
    var f = make('div', 'modal-foot');
    buttons.forEach(function (b) {
      var node = make('button', 'btn ' + (b.cls || ''), b.label);
      node.addEventListener('click', b.fn);
      if (b.disabled) node.disabled = true;
      f.appendChild(node);
    });
    box.appendChild(f);
    return f;
  }

  /* --- the deed card behind every tile ---------------------------------- */

  function showDeedCard(pos) {
    if (!state) return;
    var t = TILES[pos];
    var d = state.owned[pos];
    openModal(function (box, close) {
      box.appendChild(make('h3', '', t.name));
      var sub = t.type === 'street' ? GROUPS[t.group].name + ' district'
        : t.type === 'depot' ? 'Caravan line' : 'Guild works';
      box.appendChild(make('p', 'lede', sub + ' · ' + money(t.price) +
        (d ? ' · held by ' + Engine.player(state, d.owner).name + (d.mortgaged ? ' (mortgaged)' : '') : ' · unclaimed')));

      var table = make('table', 'deed-table');
      var rows = [];
      if (t.type === 'street') {
        rows.push(['Ground rent', money(t.rent[0])]);
        rows.push(['With the full district', money(t.rent[0] * 2)]);
        for (var h = 1; h <= 4; h++) rows.push([h + ' house' + (h > 1 ? 's' : ''), money(t.rent[h])]);
        rows.push(['Hotel', money(t.rent[5])]);
        rows.push(['Cost per building', money(t.houseCost)]);
      } else if (t.type === 'depot') {
        rows.push(['1 line held', money(25)]);
        rows.push(['2 lines held', money(50)]);
        rows.push(['3 lines held', money(100)]);
        rows.push(['4 lines held', money(200)]);
      } else {
        rows.push(['One works held', '4 × the dice']);
        rows.push(['Both works held', '10 × the dice']);
      }
      rows.push(['Mortgage value', money(t.mortgage)]);
      rows.forEach(function (r) {
        var tr = make('tr');
        tr.appendChild(make('td', '', r[0]));
        tr.appendChild(make('td', 'num', r[1]));
        table.appendChild(tr);
      });
      box.appendChild(table);
      foot(box, [{ label: 'Close', cls: 'btn-quiet', fn: close }]);
    });
  }

  /* --- manage your deeds ------------------------------------------------- */

  function showManage(s, playerId) {
    openModal(function (box, close) {
      box.appendChild(make('h3', '', 'Your deeds'));
      var p = Engine.player(s, playerId);
      box.appendChild(make('p', 'lede', money(p.cash) + ' on hand. Buildings go up evenly across a district, and a district must be whole before anything is built.'));

      var ids = Engine.propertiesOf(s, playerId);
      if (!ids.length) {
        box.appendChild(make('p', 'reason', 'You hold no deeds yet.'));
        foot(box, [{ label: 'Close', cls: 'btn-quiet', fn: close }]);
        return;
      }

      var table = make('table', 'deed-table');
      var head = make('tr');
      ['Deed', 'Rent now', 'Built', ''].forEach(function (h, i) {
        var th = make('th', i > 0 && i < 3 ? 'num' : '', h);
        head.appendChild(th);
      });
      table.appendChild(head);

      ids.forEach(function (id) {
        var t = TILES[id], d = s.owned[id];
        var tr = make('tr');

        var nameCell = make('td');
        var sw = make('span', 'deed-swatch');
        sw.style.setProperty('--band', t.type === 'street' ? GROUPS[t.group].hex : '#6C7A85');
        nameCell.appendChild(sw);
        nameCell.appendChild(document.createTextNode(t.name + (d.mortgaged ? ' (mortgaged)' : '')));
        tr.appendChild(nameCell);

        tr.appendChild(make('td', 'num', money(Engine.rentFor(s, id, 7))));
        tr.appendChild(make('td', 'num', d.houses === 5 ? 'Hotel' : String(d.houses)));

        var acts = make('td');
        var wrap = make('div', 'deed-actions');
        var build = Engine.canBuild(s, playerId, id);
        var sell = Engine.canSellHouse(s, playerId, id);

        if (t.type === 'street') {
          var bb = make('button', 'btn btn-tiny', d.houses === 4 ? 'Hotel ' + money(t.houseCost) : 'Build ' + money(t.houseCost));
          bb.disabled = !build.ok;
          if (!build.ok) bb.title = build.error;
          bb.addEventListener('click', function () { fire({ type: 'BUILD', tile: id }); close(); });
          wrap.appendChild(bb);

          var sb = make('button', 'btn btn-tiny', 'Sell');
          sb.disabled = !sell.ok;
          if (!sell.ok) sb.title = sell.error;
          sb.addEventListener('click', function () { fire({ type: 'SELL_HOUSE', tile: id }); close(); });
          wrap.appendChild(sb);
        }

        if (d.mortgaged) {
          var lift = Math.ceil(t.mortgage * 1.1);
          var ub = make('button', 'btn btn-tiny', 'Lift ' + money(lift));
          ub.disabled = p.cash < lift;
          ub.addEventListener('click', function () { fire({ type: 'UNMORTGAGE', tile: id }); close(); });
          wrap.appendChild(ub);
        } else {
          var mb = make('button', 'btn btn-tiny', 'Mortgage ' + money(t.mortgage));
          var blocked = d.houses > 0 || Engine.groupHasBuildings(s, t.group);
          mb.disabled = blocked;
          if (blocked) mb.title = 'Sell the district\'s buildings first.';
          mb.addEventListener('click', function () { fire({ type: 'MORTGAGE', tile: id }); close(); });
          wrap.appendChild(mb);
        }

        acts.appendChild(wrap);
        tr.appendChild(acts);
        table.appendChild(tr);
      });

      box.appendChild(table);
      foot(box, [{ label: 'Done', cls: 'btn-quiet', fn: close }]);
    });
  }

  /* --- build a trade ----------------------------------------------------- */

  function showTradeBuilder(s, playerId) {
    var partners = Engine.activePlayers(s).filter(function (o) { return o.id !== playerId; });
    if (!partners.length) return;
    var partner = partners[0].id;
    var picked = { give: {}, get: {} };

    openModal(function (box, close) {
      box.appendChild(make('h3', '', 'Propose a trade'));
      box.appendChild(make('p', 'lede', 'Deeds with buildings anywhere in their district cannot be traded. Sell the buildings first.'));

      var seg = make('div', 'segmented');
      partners.forEach(function (o) {
        var b = make('button', o.id === partner ? 'on' : '', o.name);
        b.addEventListener('click', function () {
          partner = o.id;
          picked = { give: {}, get: {} };
          close();
          showTradeBuilderFor(s, playerId, partner);
        });
        seg.appendChild(b);
      });
      var field = make('div', 'field');
      field.appendChild(make('span', 'field-label', 'Trading with'));
      field.appendChild(seg);
      box.appendChild(field);

      buildTradeBody(box, s, playerId, partner, picked, close);
    });
  }

  function showTradeBuilderFor(s, playerId, partner) {
    var picked = { give: {}, get: {} };
    openModal(function (box, close) {
      box.appendChild(make('h3', '', 'Propose a trade'));
      box.appendChild(make('p', 'lede', 'Trading with ' + Engine.player(s, partner).name + '.'));
      buildTradeBody(box, s, playerId, partner, picked, close);
    });
  }

  function buildTradeBody(box, s, playerId, partner, picked, close) {
    var me = Engine.player(s, playerId), them = Engine.player(s, partner);
    var grid = make('div', 'trade-grid');

    grid.appendChild(sideColumn('You give', playerId, picked.give, me));
    grid.appendChild(sideColumn('You receive', partner, picked.get, them));
    box.appendChild(grid);

    var summary = make('div', 'offer-summary');
    box.appendChild(summary);

    function sideColumn(title, ownerId, bucket, owner) {
      var col = make('div', 'trade-col');
      col.appendChild(make('h4', '', title));
      var list = make('div', 'pick-list');
      var ids = Engine.propertiesOf(s, ownerId);
      var tradable = ids.filter(function (id) { return !Engine.groupHasBuildings(s, TILES[id].group); });

      if (!tradable.length) col.appendChild(make('p', 'reason', 'No deeds available to trade.'));
      tradable.forEach(function (id) {
        var t = TILES[id];
        var row = make('label', 'pick');
        var cb = make('input');
        cb.type = 'checkbox';
        cb.addEventListener('change', function () {
          if (cb.checked) bucket[id] = true; else delete bucket[id];
          row.classList.toggle('on', cb.checked);
          refresh();
        });
        row.appendChild(cb);
        var sw = make('span', 'deed-swatch');
        sw.style.setProperty('--band', t.type === 'street' ? GROUPS[t.group].hex : '#6C7A85');
        row.appendChild(sw);
        row.appendChild(document.createTextNode(t.name));
        row.appendChild(make('span', 'num', money(t.price)));
        list.appendChild(row);
      });
      col.appendChild(list);

      var f = make('div', 'field');
      f.appendChild(make('span', 'field-label', 'Cash'));
      var input = make('input', 'text-input');
      input.type = 'number';
      input.min = '0';
      input.max = String(owner.cash);
      input.value = '0';
      input.style.maxWidth = '150px';
      input.addEventListener('input', refresh);
      bucket.__cash = input;
      f.appendChild(input);
      f.appendChild(make('p', 'hint', owner.name + ' holds ' + money(owner.cash)));
      col.appendChild(f);
      return col;
    }

    function readOffer() {
      var giveCash = Math.max(0, Math.min(me.cash, Number(picked.give.__cash.value) || 0));
      var getCash = Math.max(0, Math.min(them.cash, Number(picked.get.__cash.value) || 0));
      return {
        type: 'OFFER_TRADE', to: partner,
        giveTiles: Object.keys(picked.give).filter(numeric).map(Number),
        getTiles: Object.keys(picked.get).filter(numeric).map(Number),
        giveCash: giveCash, getCash: getCash
      };
    }
    function numeric(k) { return /^\d+$/.test(k); }

    var sendBtn;
    function refresh() {
      var o = readOffer();
      var lines = [];
      lines.push('You give: ' + describeParcel(o.giveTiles, o.giveCash));
      lines.push('You receive: ' + describeParcel(o.getTiles, o.getCash));
      summary.textContent = lines.join('   ·   ');
      var empty = !o.giveTiles.length && !o.getTiles.length && !o.giveCash && !o.getCash;
      if (sendBtn) sendBtn.disabled = empty;
    }
    function describeParcel(tiles, cash) {
      var parts = tiles.map(function (id) { return TILES[id].name; });
      if (cash > 0) parts.push(money(cash));
      return parts.length ? parts.join(', ') : 'nothing';
    }

    var f = foot(box, [
      { label: 'Send the offer', cls: 'btn-primary', fn: function () { fire(readOffer()); close(); } },
      { label: 'Cancel', cls: 'btn-quiet', fn: close }
    ]);
    sendBtn = f.querySelector('.btn-primary');
    refresh();
  }

  /* --- answer a trade ---------------------------------------------------- */

  var respondingTo = null;
  function showTradeResponse(s) {
    var offer = s.pending.offer;
    var key = JSON.stringify(offer);
    if (respondingTo === key) return;
    respondingTo = key;

    openModal(function (box, close) {
      var from = Engine.player(s, offer.from);
      box.appendChild(make('h3', '', from.name + ' proposes a trade'));

      var grid = make('div', 'trade-grid');
      grid.appendChild(parcelCol('You would receive', offer.giveTiles, offer.giveCash));
      grid.appendChild(parcelCol('You would give up', offer.getTiles, offer.getCash));
      box.appendChild(grid);

      function parcelCol(title, tiles, cash) {
        var col = make('div', 'trade-col');
        col.appendChild(make('h4', '', title));
        var list = make('div', 'pick-list');
        (tiles || []).forEach(function (id) {
          var t = TILES[id];
          var row = make('div', 'pick on');
          var sw = make('span', 'deed-swatch');
          sw.style.setProperty('--band', t.type === 'street' ? GROUPS[t.group].hex : '#6C7A85');
          row.appendChild(sw);
          row.appendChild(document.createTextNode(t.name));
          list.appendChild(row);
        });
        if (cash > 0) {
          var c = make('div', 'pick on');
          c.appendChild(document.createTextNode(money(cash) + ' in cash'));
          list.appendChild(c);
        }
        if (!list.children.length) list.appendChild(make('p', 'reason', 'Nothing.'));
        col.appendChild(list);
        return col;
      }

      foot(box, [
        { label: 'Accept', cls: 'btn-primary', fn: function () { respondingTo = null; fire({ type: 'RESPOND_TRADE', accept: true }); close(); } },
        { label: 'Decline', cls: 'btn-quiet', fn: function () { respondingTo = null; fire({ type: 'RESPOND_TRADE', accept: false }); close(); } }
      ]);
    });
  }

  function confirmConcede(s) {
    openModal(function (box, close) {
      box.appendChild(make('h3', '', 'Concede?'));
      box.appendChild(make('p', 'lede', 'Everything you hold passes to whoever you owe, and you are out of the game.'));
      foot(box, [
        { label: 'Concede', cls: 'btn-danger', fn: function () { fire({ type: 'BANKRUPT' }); close(); } },
        { label: 'Keep playing', cls: 'btn-quiet', fn: close }
      ]);
    });
  }

  function showGameOver(s) {
    var ranked = s.players.slice().sort(function (a, b) {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      return Engine.scoreOf(s, b) - Engine.scoreOf(s, a);
    });
    openModal(function (box, close) {
      var winner = s.winner ? Engine.player(s, s.winner) : null;
      box.appendChild(make('h3', '', winner ? winner.name + ' holds the table' : 'The table breaks up'));
      box.appendChild(make('p', 'lede', 'Final holdings, counting cash, deeds and everything built on them.'));
      var list = make('ol', 'result-list');
      ranked.forEach(function (p, i) {
        var row = make('li', 'result-row' + (winner && p.id === winner.id ? ' is-winner' : ''));
        row.appendChild(make('span', 'result-rank', String(i + 1)));
        var name = make('span', '', p.name + (p.bankrupt ? ' · ruined' : ''));
        row.appendChild(name);
        row.appendChild(make('span', 'result-score', money(Engine.scoreOf(s, p))));
        list.appendChild(row);
      });
      box.appendChild(list);
      foot(box, [
        { label: 'Back to the start', cls: 'btn-primary', fn: function () { close(); if (handlers.onQuit) handlers.onQuit(); } },
        { label: 'Look at the board', cls: 'btn-quiet', fn: close }
      ]);
    });
  }

  function showRules() {
    openModal(function (box, close) {
      box.appendChild(make('h3', '', 'House rules'));
      var items = [
        ['The circuit', 'Forty spaces. Pass the Gate and collect ' + money(Data.RULES.goSalary) + '. Two dice; doubles give you another roll, three doubles in a row and the watch takes you in.'],
        ['Deeds', 'Land on something unclaimed and you may buy it at the printed price. Land on someone else\'s and you pay their rent.'],
        ['Districts', 'Hold every street in a district and its ground rent doubles. Then you can build — evenly, up to four houses and a hotel.'],
        ['Lines and works', 'Caravan lines pay 25, 50, 100 or 200 depending on how many one player holds. Guild works charge four times the dice, or ten if one player holds both.'],
        ['The Keep', 'Get out by rolling doubles, paying the ' + money(Data.RULES.bail) + ' fine, or spending a Writ of Pardon. After three turns you pay and leave.'],
        ['The Commons', 'Fines and taxes pile up in the middle. Land on the Commons and the pot is yours.'],
        ['Money trouble', 'If you cannot pay, sell buildings and mortgage deeds. Mortgaged deeds earn no rent; lifting a mortgage costs ten per cent over the loan. If you still cannot cover it, you concede and everything passes to whoever you owed.'],
        ['Winning', 'Last player solvent takes the table. With a round limit, the largest holdings win instead.']
      ];
      items.forEach(function (it) {
        box.appendChild(make('h4', 'minor-title', it[0]));
        box.appendChild(make('p', '', it[1]));
      });
      foot(box, [{ label: 'Close', cls: 'btn-quiet', fn: close }]);
    });
  }

  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2600);
  }

  /* ------------------------------------------------------------------- init */

  function init(opts) {
    handlers = opts || {};
    el = {
      board: $('board'), tokens: $('token-layer'), roster: $('roster'), actions: $('actions'),
      log: $('log'), banner: $('turn-banner'), potValue: $('pot-value'),
      die1: $('die-1'), die2: $('die-2'), trayCaption: $('tray-caption'),
      deckFate: $('deck-fate'), deckLedger: $('deck-ledger'),
      drawnCard: $('drawn-card'), drawnKind: $('drawn-kind'), drawnText: $('drawn-text'),
      modalRoot: $('modal-root'), toast: $('toast')
    };
    buildBoard();
    paintDie(el.die1, 1);
    paintDie(el.die2, 1);

    el.drawnCard.addEventListener('click', hideCard);
    el.modalRoot.addEventListener('click', function (e) { if (e.target === el.modalRoot) closeModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalOpen()) {
        /* A pending trade must be answered, so Escape cannot dismiss it. */
        if (state && state.pending && state.pending.kind === 'trade' && ctx.controls[state.pending.offer.to]) return;
        closeModal();
      }
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!state) return;
        state.players.forEach(function (p, i) {
          var a = anchor(p.pos, i);
          if (tokenEls[p.id]) tokenEls[p.id].style.transform = 'translate(' + a.x + 'px,' + a.y + 'px)';
        });
      }, 120);
    });
  }

  function reset() {
    state = null;
    rendered = { dice: null, positions: {}, cardKey: null, cash: {}, logLen: 0 };
    respondingTo = null;
    queue = Promise.resolve();
    el.log.innerHTML = '';
    el.tokens.innerHTML = '';
    hideCard();
    closeModal();
  }

  root.LTUI = {
    init: init,
    apply: apply,
    reset: reset,
    toast: toast,
    showRules: showRules,
    showGameOver: showGameOver,
    closeModal: closeModal,
    idle: function () { return queue; }
  };
})(window);

/* ==========================================================================
 * Landlord's Table — main.js
 *
 * Wires the screens together and owns the game session. Two modes:
 *
 *   local  — the engine runs here in the tab, humans share the screen, and
 *            this file drives the house players.
 *   online — the server owns the state and drives the house players; this
 *            file only sends intents and renders whatever comes back.
 * ========================================================================== */
(function (root) {
  'use strict';

  var Data = root.LTData, Engine = root.LTEngine, AI = root.LTAI, UI = root.LTUI, Net = root.LTNet;

  var session = {
    mode: null,          // 'local' | 'online'
    state: null,
    controls: {},        // playerIds this browser may act for
    lobby: null,
    myId: null,
    code: null
  };

  var setup = { total: 4, humans: 1, limit: 0, names: [] };
  var onlineSetup = { seats: 4, limit: 0 };

  var cpuTimer = null;
  var cpuBudget = { turn: -1, left: 6 };

  function $(id) { return document.getElementById(id); }
  function show(viewId) {
    ['view-home', 'view-setup', 'view-online', 'view-lobby', 'view-game'].forEach(function (v) {
      $(v).classList.toggle('is-active', v === viewId);
    });
  }

  /* ------------------------------------------------------------ local play */

  function currentActor(s) {
    if (!s || s.phase !== 'playing') return null;
    if (s.pending && s.pending.kind === 'trade') return s.pending.offer.to;
    return Engine.current(s).id;
  }

  function pushState(s) {
    session.state = s;
    return UI.apply(s, { controls: session.controls });
  }

  function dispatch(action) {
    var s = session.state;
    if (!s) return;
    var actor = currentActor(s);
    if (!actor) return;

    if (session.mode === 'online') {
      if (!session.controls[actor]) return;
      Net.send({ t: 'action', action: action });
      return;
    }

    var r = Engine.apply(s, actor, action);
    if (!r.ok) { UI.toast(r.error); return; }
    pushState(r.state).then(driveHousePlayers);
  }

  /* Let the house players take their moves, one at a time, with a beat
   * between them so a human can follow what happened. */
  function driveHousePlayers() {
    clearTimeout(cpuTimer);
    if (session.mode !== 'local') return;
    var s = session.state;
    if (!s || s.phase !== 'playing') return;

    var actor = currentActor(s);
    var p = Engine.player(s, actor);
    if (!p || !p.isCPU) return;

    if (cpuBudget.turn !== s.turnsTaken) { cpuBudget.turn = s.turnsTaken; cpuBudget.left = 6; }

    var action = AI.decide(s, actor, { manageBudget: cpuBudget.left });
    if (!action) return;
    if (action.type !== 'ROLL' && action.type !== 'END_TURN') cpuBudget.left -= 1;

    var beat = action.type === 'ROLL' ? 780 : action.type === 'END_TURN' ? 480 : 620;
    cpuTimer = setTimeout(function () {
      var r = Engine.apply(session.state, actor, action);
      if (!r.ok) {
        /* Should not happen — fall back to something legal so play continues. */
        console.warn('house player rejected:', action.type, r.error);
        var legal = Engine.legalActions(session.state, actor);
        var fb = legal.indexOf('END_TURN') !== -1 ? { type: 'END_TURN' }
          : legal.indexOf('DECLINE') !== -1 ? { type: 'DECLINE' }
          : legal.indexOf('ROLL') !== -1 ? { type: 'ROLL' } : null;
        if (!fb) return;
        r = Engine.apply(session.state, actor, fb);
        if (!r.ok) return;
      }
      pushState(r.state).then(driveHousePlayers);
    }, beat);
  }

  function startLocalGame() {
    var seats = [];
    for (var i = 0; i < setup.total; i++) {
      var human = i < setup.humans;
      seats.push({
        id: 'p' + i,
        name: (setup.names[i] || '').trim() || defaultName(i, human),
        isCPU: !human,
        personality: Data.PERSONALITIES[(i + Math.floor(Math.random() * 4)) % Data.PERSONALITIES.length].key
      });
    }
    session.mode = 'local';
    session.controls = {};
    seats.forEach(function (s) { if (!s.isCPU) session.controls[s.id] = true; });
    cpuBudget = { turn: -1, left: 6 };

    UI.reset();
    var state = Engine.createGame(seats, { turnLimit: setup.limit || null });
    show('view-game');
    pushState(state).then(driveHousePlayers);
  }

  function defaultName(i, human) {
    if (human) return 'Player ' + (i + 1);
    return Data.CPU_NAMES[i % Data.CPU_NAMES.length];
  }

  /* ------------------------------------------------------------ setup form */

  function renderSeatList() {
    var list = $('seat-list');
    list.innerHTML = '';
    for (var i = 0; i < setup.total; i++) {
      (function (i) {
        var human = i < setup.humans;
        var row = document.createElement('div');
        row.className = 'seat-row';

        var chip = document.createElement('span');
        chip.className = 'seat-chip';
        chip.textContent = Data.TOKENS[i].glyph;
        chip.style.color = Data.TOKENS[i].color;
        row.appendChild(chip);

        var kind = document.createElement('span');
        kind.className = 'seat-kind';
        kind.textContent = human ? 'Human' : 'House';
        row.appendChild(kind);

        var input = document.createElement('input');
        input.className = 'text-input';
        input.maxLength = 14;
        input.value = setup.names[i] || defaultName(i, human);
        input.addEventListener('input', function () { setup.names[i] = input.value; });
        row.appendChild(input);
        list.appendChild(row);
      })(i);
    }
  }

  function bindSegmented(id, onPick) {
    var group = $(id);
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      Array.prototype.forEach.call(group.children, function (c) { c.classList.toggle('on', c === btn); });
      onPick(Number(btn.dataset.v));
    });
  }

  function syncHumanOptions() {
    var group = $('seg-humans');
    var chosen = null;
    Array.prototype.forEach.call(group.children, function (btn) {
      var v = Number(btn.dataset.v);
      btn.hidden = v > setup.total;
      if (v > setup.total && btn.classList.contains('on')) btn.classList.remove('on');
      if (btn.classList.contains('on')) chosen = v;
    });
    if (chosen === null) {
      setup.humans = Math.min(setup.humans, setup.total);
      Array.prototype.forEach.call(group.children, function (btn) {
        btn.classList.toggle('on', Number(btn.dataset.v) === setup.humans);
      });
    }
  }

  /* ---------------------------------------------------------------- online */

  function renderLobby(lobby) {
    session.lobby = lobby;
    $('lobby-code').textContent = lobby.code;
    var list = $('lobby-list');
    list.innerHTML = '';

    lobby.seats.forEach(function (seat, i) {
      var li = document.createElement('li');
      li.className = 'lobby-seat' + (seat.ready ? ' is-ready' : '') + (seat.open ? ' is-empty' : '');

      var chip = document.createElement('span');
      chip.className = 'seat-chip';
      chip.textContent = Data.TOKENS[i].glyph;
      chip.style.color = Data.TOKENS[i].color;
      li.appendChild(chip);

      var name = document.createElement('span');
      name.textContent = seat.open ? 'Open seat — a house player will take it' : seat.name + (seat.id === session.myId ? ' (you)' : '');
      li.appendChild(name);

      var st = document.createElement('span');
      st.className = 'seat-state';
      st.textContent = seat.open ? 'Empty' : (seat.host ? 'Host' : (seat.ready ? 'Ready' : 'Waiting'));
      li.appendChild(st);
      list.appendChild(li);
    });

    var isHost = lobby.hostId === session.myId;
    $('lobby-host-only').hidden = !isHost;
    $('btn-host-start').hidden = !isHost;
    $('btn-ready').hidden = isHost;
  }

  function bindNet() {
    Net.on('joined', function (msg) {
      session.myId = msg.you;
      session.code = msg.lobby.code;
      sessionStorage.setItem('lt-seat', JSON.stringify({ code: msg.lobby.code, token: msg.token }));
      renderLobby(msg.lobby);
      show('view-lobby');
      $('lobby-error').hidden = true;
    });

    Net.on('lobby', function (msg) { renderLobby(msg.lobby); });

    Net.on('state', function (msg) {
      if (session.mode !== 'online') {
        session.mode = 'online';
        UI.reset();
      }
      session.controls = {};
      session.controls[session.myId] = true;
      if ($('view-game').classList.contains('is-active') === false) show('view-game');
      pushState(msg.state);
    });

    Net.on('error', function (msg) {
      var box = $('view-lobby').classList.contains('is-active') ? $('lobby-error') : $('online-error');
      box.textContent = msg.message;
      box.hidden = false;
      if ($('view-game').classList.contains('is-active')) UI.toast(msg.message);
    });

    Net.on('dropped', function () {
      if (session.mode === 'online') UI.toast('Connection lost — trying to get back in.');
    });

    Net.on('note', function (msg) { UI.toast(msg.message); });
  }

  function goOnline() {
    if (!Net.available()) {
      $('home-net-note').textContent = 'Online play needs the table server: run `node server.js` and open http://localhost:8080.';
      return;
    }
    $('online-error').hidden = true;
    show('view-online');
    Net.connect();
  }

  /* ------------------------------------------------------------------ boot */

  function boot() {
    UI.init({
      onAction: dispatch,
      onQuit: function () { leaveGame(); }
    });

    /* home */
    $('btn-goto-setup').addEventListener('click', function () { renderSeatList(); show('view-setup'); });
    $('btn-goto-online').addEventListener('click', goOnline);
    $('btn-goto-rules').addEventListener('click', UI.showRules);
    if (!Net.available()) {
      $('home-net-note').textContent = 'Opened straight from a file, so online play is off. Run `node server.js` for that.';
    }

    document.querySelectorAll('[data-back]').forEach(function (btn) {
      btn.addEventListener('click', function () { show(btn.dataset.back); });
    });

    /* setup */
    bindSegmented('seg-total', function (v) {
      setup.total = v;
      if (setup.humans > v) setup.humans = v;
      syncHumanOptions();
      renderSeatList();
    });
    bindSegmented('seg-humans', function (v) { setup.humans = v; renderSeatList(); });
    bindSegmented('seg-limit', function (v) { setup.limit = v; });
    $('btn-start-local').addEventListener('click', startLocalGame);
    syncHumanOptions();
    renderSeatList();

    /* online */
    bindNet();
    bindSegmented('seg-online-seats', function (v) { onlineSetup.seats = v; });
    bindSegmented('seg-online-limit', function (v) { onlineSetup.limit = v; });

    $('btn-host').addEventListener('click', function () {
      Net.send({ t: 'host', name: playerName(), seats: onlineSetup.seats });
    });
    $('btn-join').addEventListener('click', function () {
      var code = ($('join-code').value || '').trim().toUpperCase();
      if (code.length < 4) {
        $('online-error').textContent = 'A table code is five letters.';
        $('online-error').hidden = false;
        return;
      }
      Net.send({ t: 'join', name: playerName(), code: code });
    });
    $('btn-ready').addEventListener('click', function () {
      Net.send({ t: 'ready' });
    });
    $('btn-host-start').addEventListener('click', function () {
      Net.send({ t: 'start', turnLimit: onlineSetup.limit || null });
    });
    $('btn-copy-code').addEventListener('click', function () {
      if (navigator.clipboard && session.code) {
        navigator.clipboard.writeText(session.code).then(function () { UI.toast('Code copied.'); });
      }
    });
    $('btn-leave-lobby').addEventListener('click', leaveGame);
    $('btn-quit').addEventListener('click', leaveGame);
  }

  function playerName() {
    var v = ($('online-name').value || '').trim();
    return v || 'Guest';
  }

  function leaveGame() {
    clearTimeout(cpuTimer);
    if (session.mode === 'online') {
      Net.close();
      bindNet();
      sessionStorage.removeItem('lt-seat');
    }
    session.mode = null;
    session.state = null;
    session.controls = {};
    session.myId = null;
    UI.reset();
    show('view-home');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);

  return { Data: LTData, Engine: LTEngine, AI: LTAI, LTData: LTData, LTEngine: LTEngine, LTAI: LTAI };
});
