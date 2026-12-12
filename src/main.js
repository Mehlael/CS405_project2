import './style.css';
import { SpaceRacerGame } from './game/SpaceRacerGame.js';

const app = document.getElementById('app');
const game = new SpaceRacerGame(app);
window.__spaceRacer = game;
game.init();
