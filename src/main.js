import { GameManager } from './core/GameManager.js';

const canvas = document.getElementById('game-canvas');
const game = new GameManager(canvas);
game.update();

window.omniShift = game;
