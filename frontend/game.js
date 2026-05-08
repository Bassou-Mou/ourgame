/* ── Configuration ────────────────────────────────────────────── */
const MY_ID = 'P' + Math.random().toString(36).slice(2, 6).toUpperCase();
const WS_URL = 'http://localhost:8080/game-ws';

const MAP_W  = 2400;
const MAP_H  = 1800;
const VIEW_W = 700;
const VIEW_H = 440;
const SPEED  = 180;

const COLORS = [0x5566ff, 0xff4488, 0x44ffaa, 0xffaa33, 0xcc44ff, 0xff5544];
const playerColors = {};

/* ── WebSocket ────────────────────────────────────────────────── */
let stompClient = null;
let wsReady     = false;

function connectWS() {
  stompClient       = Stomp.over(new SockJS(WS_URL));
  stompClient.debug = null;

  stompClient.connect({}, () => {
    wsReady = true;
    document.getElementById('ws-dot').className   = 'dot connected';
    document.getElementById('ws-label').textContent = 'Connected';
    document.getElementById('my-id').textContent    = MY_ID;

    stompClient.subscribe('/topic/positions', (msg) => {
      const pos = JSON.parse(msg.body);
      if (pos.playerId !== MY_ID && window.gameScene) {
        window.gameScene.updateRemotePlayer(pos.playerId, pos.x, pos.y);
      }
    });

    stompClient.subscribe('/topic/players', (msg) => {
      const evt = JSON.parse(msg.body);
      if (evt.type === 'leave' && window.gameScene) {
        window.gameScene.removeRemotePlayer(evt.playerId);
      }
    });

    stompClient.send('/app/player/join', {}, JSON.stringify({ playerId: MY_ID, type: 'join' }));

    setTimeout(() => {
      if (window.gameScene) {
        sendPosition(window.gameScene.player.x, window.gameScene.player.y);
      }
    }, 150);
  });
}

function sendPosition(x, y) {
  if (!wsReady) return;
  stompClient.send('/app/player/move', {}, JSON.stringify({
    playerId: MY_ID,
    x: Math.round(x),
    y: Math.round(y)
  }));
}

/* ── Phaser Scene ─────────────────────────────────────────────── */
class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.remotePlayers = {};
  }

  /* ---- preload ---- */
  preload() {
    this.load.image('player', 'assets/red_character.png');
  }

  /* ---- create ---- */
  create() {
    window.gameScene = this;

    /* Physics world = taille de la map */
    this.physics.world.setBounds(0, 0, MAP_W, MAP_H);

    /* Construire la map (fond + murs dessinés + corps physiques) */
    this.walls = this.physics.add.staticGroup();
    this.buildMap();

    /* Joueur local */
    this.player = this.physics.add.sprite(MAP_W / 2, MAP_H / 2, 'player');
    this.player.setDisplaySize(40, 40);
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);

    /* Collisions joueur ↔ murs */
    this.physics.add.collider(this.player, this.walls);

    /* Caméra suit le joueur — effet smooth comme Among Us */
    this.cameras.main.setBounds(0, 0, MAP_W, MAP_H);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    /* Contrôles */
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd    = this.input.keyboard.addKeys({ up:'W', down:'S', left:'A', right:'D' });

    this.lastSend = 0;
    connectWS();
  }

  /* ---- buildMap ---- */
  buildMap() {
    const gfx = this.add.graphics();

    /* ── Fond de la map ── */
    gfx.fillStyle(0x12122a, 1);
    gfx.fillRect(0, 0, MAP_W, MAP_H);

    /* ── Grille légère ── */
    gfx.lineStyle(1, 0x1e1e3a, 1);
    for (let x = 0; x <= MAP_W; x += 48) { gfx.moveTo(x, 0); gfx.lineTo(x, MAP_H); }
    for (let y = 0; y <= MAP_H; y += 48) { gfx.moveTo(0, y); gfx.lineTo(MAP_W, y); }
    gfx.strokePath();

    /* ── Zones de sol colorées (salles) ── */
    const rooms = [
      { x: 40,   y: 40,   w: 500, h: 340, color: 0x1a2a3a },  // salle 1
      { x: 700,  y: 40,   w: 460, h: 280, color: 0x1a3a2a },  // salle 2
      { x: 1300, y: 40,   w: 500, h: 360, color: 0x2a1a3a },  // salle 3
      { x: 1850, y: 40,   w: 500, h: 300, color: 0x2a2a1a },  // salle 4
      { x: 40,   y: 580,  w: 400, h: 360, color: 0x2a1a1a },  // salle 5
      { x: 600,  y: 480,  w: 520, h: 460, color: 0x1a2a2a },  // salle centrale
      { x: 1300, y: 540,  w: 460, h: 380, color: 0x2a2a2a },  // salle 7
      { x: 1850, y: 500,  w: 500, h: 360, color: 0x1a1a3a },  // salle 8
      { x: 40,   y: 1100, w: 460, h: 360, color: 0x1a3a1a },  // salle 9
      { x: 700,  y: 1100, w: 500, h: 360, color: 0x3a1a2a },  // salle 10
      { x: 1300, y: 1100, w: 480, h: 360, color: 0x1a2a3a },  // salle 11
      { x: 1900, y: 1100, w: 460, h: 360, color: 0x2a1a3a },  // salle 12
    ];
    rooms.forEach(r => {
      gfx.fillStyle(r.color, 1);
      gfx.fillRect(r.x, r.y, r.w, r.h);
    });

    /* ── Définition des murs [x, y, largeur, hauteur] ── */
    /*
     *  Convention : chaque mur est un rectangle.
     *  On dessine le rectangle ET on crée un corps statique pour la physique.
     */
    const wallDefs = [
      /* ─ Bordure extérieure ─ */
      [0,        0,        MAP_W, 36   ],   // haut
      [0,        MAP_H-36, MAP_W, 36   ],   // bas
      [0,        0,        36,    MAP_H],   // gauche
      [MAP_W-36, 0,        36,    MAP_H],   // droite

      /* ─ Séparations horizontales principales ─ */
      [36,  420, 530,  36],
      [36,  960, 520,  36],
      [36, 1480, 520,  36],

      [680, 360, 500,  36],
      [680, 980, 500,  36],
      [680,1480, 500,  36],

      [1280, 440, 500, 36],
      [1280, 960, 500, 36],
      [1280,1480, 500, 36],

      [1880, 420, 484, 36],
      [1880, 900, 484, 36],
      [1880,1480, 484, 36],

      /* ─ Séparations verticales principales ─ */
      [580,  36, 36, 400],
      [580, 420, 36, 580],
      [580,1040, 36, 440],
      [580,1520, 36, 244],

      [1240,  36, 36, 430],
      [1240, 500, 36, 500],
      [1240,1040, 36, 440],
      [1240,1520, 36, 244],

      [1880,  36, 36, 400],
      [1880, 470, 36, 460],
      [1880,1040, 36, 440],
      [1880,1520, 36, 244],

      /* ─ Murs intérieurs (obstacles dans les salles) ─ */
      [120,  120, 200, 36],
      [120,  200, 36,  160],
      [340,  180, 160, 36],

      [780,  120, 220, 36],
      [780,  120, 36,  180],

      [1380, 100, 36,  280],
      [1380, 100, 260, 36],

      [1950, 120, 300, 36],
      [2220, 120, 36,  180],

      [100,  680, 260, 36],
      [100,  680, 36,  220],

      [700,  580, 36,  300],
      [700,  580, 360, 36],
      [700,  860, 220, 36],

      [1360, 620, 300, 36],
      [1360, 620, 36,  200],
      [1360, 820, 200, 36],

      [1960, 580, 36,  280],
      [1960, 580, 300, 36],
      [1960, 820, 280, 36],

      [100,  1200, 280, 36],
      [100,  1200, 36,  200],

      [780,  1180, 300, 36],
      [780,  1180, 36,  200],
      [780,  1360, 200, 36],

      [1360, 1180, 36,  280],
      [1360, 1440, 320, 36],
      [1660, 1180, 36,  260],

      [1960, 1200, 300, 36],
      [2220, 1200, 36,  200],
      [1960, 1380, 260, 36],

      /* ─ Couloirs (petits piliers) ─ */
      [620,  450, 60,  60],
      [1260, 450, 60,  60],
      [620,  990, 60,  60],
      [1260, 990, 60,  60],
      [1920, 450, 60,  60],
      [1920, 990, 60,  60],
    ];

    /* Dessin graphique des murs */
    gfx.lineStyle(2, 0x6a6aaa, 1);
    gfx.fillStyle(0x2a2a5a, 1);
    wallDefs.forEach(([x, y, w, h]) => {
      gfx.fillRect(x, y, w, h);
      gfx.strokeRect(x, y, w, h);
    });

    /* Corps physiques statiques */
    wallDefs.forEach(([x, y, w, h]) => {
      const wall = this.walls.create(x + w / 2, y + h / 2, null);
      wall.setVisible(false);
      wall.body.setSize(w, h);
      wall.refreshBody();
    });
  }

  /* ---- updateRemotePlayer ---- */
  updateRemotePlayer(id, x, y) {
    if (!this.remotePlayers[id]) {
      const idx = Object.keys(this.remotePlayers).length % (COLORS.length - 1) + 1;
      playerColors[id] = COLORS[idx];
      this.remotePlayers[id] = { circle: this.add.graphics().setDepth(9), x, y };
    }
    const p = this.remotePlayers[id];
    p.x = x;
    p.y = y;
    p.circle.clear();
    p.circle.fillStyle(playerColors[id], 0.85);
    p.circle.fillCircle(x, y, 18);
  }

  /* ---- removeRemotePlayer ---- */
  removeRemotePlayer(id) {
    if (this.remotePlayers[id]) {
      this.remotePlayers[id].circle.destroy();
      delete this.remotePlayers[id];
    }
  }

  /* ---- update ---- */
  update(time, delta) {
    /* Réinitialiser la vélocité chaque frame */
    this.player.setVelocity(0, 0);

    const left  = this.wasd.left.isDown  || this.cursors.left.isDown;
    const right = this.wasd.right.isDown || this.cursors.right.isDown;
    const up    = this.wasd.up.isDown    || this.cursors.up.isDown;
    const down  = this.wasd.down.isDown  || this.cursors.down.isDown;

    if (left)  this.player.setVelocityX(-SPEED);
    if (right) this.player.setVelocityX(SPEED);
    if (up)    this.player.setVelocityY(-SPEED);
    if (down)  this.player.setVelocityY(SPEED);

    /* Normaliser la vitesse en diagonale */
    if ((left || right) && (up || down)) {
      const v = this.player.body.velocity;
      const factor = 1 / Math.SQRT2;
      this.player.setVelocity(v.x * factor, v.y * factor);
    }

    /* Retourner le sprite selon la direction */
    if (left)  this.player.setFlipX(true);
    if (right) this.player.setFlipX(false);

    /* Envoyer la position au serveur */
    const moved = left || right || up || down;
    if (moved && time - this.lastSend > 50) {
      sendPosition(this.player.x, this.player.y);
      this.lastSend = time;
    }
  }
}

/* ── Lancement Phaser ─────────────────────────────────────────── */
new Phaser.Game({
  type: Phaser.AUTO,
  width:  VIEW_W,
  height: VIEW_H,
  parent: 'game-container',
  backgroundColor: '#12122a',
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: 0 }, debug: false }
  },
  scene: GameScene
});