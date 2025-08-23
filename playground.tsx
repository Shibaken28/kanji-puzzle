/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {html, LitElement} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {classMap} from 'lit/directives/class-map.js';
import {IDIOM_POOL} from './idiom-pool.js';

// --- Type Definitions ---
interface Solution {
  idiom: string;
  reading: string;
}

interface GridTile {
  char: string;
  state: 'default' | 'selected' | 'used';
}

// --- Constants ---
const TOTAL_SOLUTIONS = 25;
const ADVANCED_COUNT = 8; // Number of advanced idioms to include
const STANDARD_COUNT = TOTAL_SOLUTIONS - ADVANCED_COUNT;
const CONFETTI_COUNT = 150;

@customElement('kanji-puzzle-game')
export class KanjiPuzzleGame extends LitElement {
  // --- Component State ---
  @state() private gameState: 'start' | 'playing' | 'finished' = 'start';
  @state() private gridTiles: GridTile[] = [];
  @state() private solutions: Solution[] = [];
  @state() private selectedIndexes: number[] = [];
  @state() private foundSolutions: Solution[] = [];
  @state() private elapsedTime = 0;
  @state() private incorrectGuess = false;
  @state() private correctGuessIndexes: number[] = [];
  @state() private hintedIndexes: number[] = [];
  @state() private timePenaltyApplied = false;

  private timerId?: number;
  
  // --- Lifecycle Methods ---
  createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    this.prepareNewGame(false); // Load the first puzzle without starting
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopTimer();
  }

  // --- Game Flow Methods ---
  private prepareNewGame(startImmediately = true) {
    this.stopTimer();
    
    // Reset all game state variables
    this.elapsedTime = 0;
    this.foundSolutions = [];
    this.selectedIndexes = [];
    this.correctGuessIndexes = [];
    this.hintedIndexes = [];

    // --- Puzzle Generation from Pool ---
    const standardIdioms = this.selectRandomItems(IDIOM_POOL.standard, STANDARD_COUNT);
    const advancedIdioms = this.selectRandomItems(IDIOM_POOL.advanced, ADVANCED_COUNT);
    
    this.solutions = [...standardIdioms, ...advancedIdioms];
    
    const allChars = this.solutions.flatMap(s => s.idiom.split(''));
    const shuffledCharacters = this.shuffleArray(allChars);
    
    if (shuffledCharacters.length !== 100) {
        console.error("Critical Error: Character count is not 100. Check the idiom pool.", {
            count: shuffledCharacters.length,
            solutions: this.solutions
        });
        // Handle error gracefully in a real app, maybe show an error message.
        return;
    }

    this.gridTiles = shuffledCharacters.map(char => ({ char, state: 'default' }));

    if (startImmediately) {
      this.startGame();
    } else {
      this.gameState = 'start';
    }
  }

  private startGame() {
    // Reset progress but keep the board and solutions
    this.elapsedTime = 0;
    this.foundSolutions = [];
    this.gridTiles = this.gridTiles.map(tile => ({...tile, state: 'default'}));
    this.selectedIndexes = [];
    this.correctGuessIndexes = [];
    this.hintedIndexes = [];
    
    this.gameState = 'playing';
    this.startTimer();
  }

  private startTimer() {
    this.stopTimer(); // Ensure no multiple timers are running
    this.timerId = window.setInterval(() => {
        this.elapsedTime++;
    }, 1000);
  }

  private stopTimer() {
    if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = undefined;
    }
  }

  private finishGame() {
    this.stopTimer();
    this.gameState = 'finished';
  }

  // --- User Interaction Handlers ---
  private handleTileClick(index: number) {
    if (this.gameState !== 'playing' || this.gridTiles[index].state === 'used' || this.selectedIndexes.length >= 4) {
      return;
    }

    const newGridTiles = [...this.gridTiles];
    const existingSelectionIndex = this.selectedIndexes.indexOf(index);

    if (existingSelectionIndex > -1) {
        this.selectedIndexes.splice(existingSelectionIndex, 1);
        newGridTiles[index] = { ...newGridTiles[index], state: 'default' };
    } else {
        this.selectedIndexes.push(index);
        newGridTiles[index] = { ...newGridTiles[index], state: 'selected' };
    }
    
    this.gridTiles = newGridTiles;

    if (this.selectedIndexes.length === 4) {
      this.checkSolution();
    }
  }

  private handleHintClick() {
    if (this.gameState !== 'playing' || this.hintedIndexes.length > 0) return;

    this.elapsedTime += 60;
    this.timePenaltyApplied = true;
    setTimeout(() => { this.timePenaltyApplied = false; }, 500);
    
    const unsolvedSolution = this.solutions.find(s => !this.foundSolutions.some(fs => fs.idiom === s.idiom));

    if (unsolvedSolution) {
        const hintIndices: number[] = [];
        const neededChars = [...unsolvedSolution.idiom];
        const availableTiles = this.gridTiles
            .map((tile, index) => ({...tile, originalIndex: index}))
            .filter(tile => tile.state !== 'used');

        for (const char of neededChars) {
            const tileIndex = availableTiles.findIndex(tile => tile.char === char);
            if (tileIndex !== -1) {
                hintIndices.push(availableTiles[tileIndex].originalIndex);
                availableTiles.splice(tileIndex, 1); // Prevent reusing the same tile
            }
        }
        
        if (hintIndices.length === 4) {
            this.hintedIndexes = hintIndices;
            setTimeout(() => {
                this.hintedIndexes = [];
            }, 2000);
        }
    }
  }

  private checkSolution() {
    const selectedChars = this.selectedIndexes.map(i => this.gridTiles[i].char);
    const sortedSelection = [...selectedChars].sort().join('');
    
    const remainingSolutions = this.solutions.filter(s => !this.foundSolutions.some(fs => fs.idiom === s.idiom));

    const correctSolution = remainingSolutions.find(solution => {
      const sortedSolution = [...solution.idiom].sort().join('');
      return sortedSelection === sortedSolution;
    });

    if (correctSolution) {
      this.foundSolutions = [...this.foundSolutions, correctSolution].sort((a,b) => a.reading.localeCompare(b.reading));
      this.correctGuessIndexes = [...this.selectedIndexes];
      
      const newGridTiles = [...this.gridTiles];
      this.selectedIndexes.forEach(i => {
          newGridTiles[i] = { ...newGridTiles[i], state: 'used' };
      });
      this.gridTiles = newGridTiles;
      
      setTimeout(() => { this.correctGuessIndexes = []; }, 800);
      this.selectedIndexes = [];

      if (this.foundSolutions.length === TOTAL_SOLUTIONS) {
          this.finishGame();
      }
    } else {
      this.incorrectGuess = true;
      setTimeout(() => {
        this.incorrectGuess = false;
        const newGridTiles = [...this.gridTiles];
        this.selectedIndexes.forEach(i => {
          if (newGridTiles[i].state === 'selected') {
            newGridTiles[i] = { ...newGridTiles[i], state: 'default' };
          }
        });
        this.gridTiles = newGridTiles;
        this.selectedIndexes = [];
      }, 500);
    }
  }

  // --- Helpers ---
  private formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private shuffleArray<T>(array: T[]): T[] {
    const newArray = [...array];
    // Fisher-Yates (aka Knuth) Shuffle
    for (let i = newArray.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
  }

  private selectRandomItems<T>(array: T[], count: number): T[] {
    return this.shuffleArray(array).slice(0, count);
  }

  // --- Render Methods ---
  renderStartScreen() {
      return html`
        <div class="overlay-container">
            <h1>四字熟語タイムアタック</h1>
            <p>10x10のグリッドに隠された25個の四字熟語を、できるだけ速く見つけ出そう！</p>
            <button class="start-button" @click=${this.startGame}>ゲーム開始</button>
        </div>
      `;
  }
  
  renderConfetti() {
    const colors = ['#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196F3', '#03a9f4', '#00bcd4', '#009688', '#4CAF50', '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107', '#ff9800'];
    return html`
        <div class="confetti-container">
            ${Array.from({ length: CONFETTI_COUNT }).map(() => {
                const style = `
                    left: ${Math.random() * 100}%;
                    background-color: ${colors[Math.floor(Math.random() * colors.length)]};
                    animation-delay: ${Math.random() * 2}s;
                    animation-duration: ${3 + Math.random() * 3}s;
                    --x-end: ${Math.random() * 200 - 100}px;
                    --rotation-end: ${Math.random() * 1080 - 540}deg;
                `;
                return html`<i class="confetti-piece" style=${style}></i>`;
            })}
        </div>
    `;
  }

  renderFinishedScreen() {
      return html`
        <div class="overlay-container finished">
            ${this.renderConfetti()}
            <div class="message-box">
                <h2>クリア！</h2>
                <p>あなたのタイムは ${this.formatTime(this.elapsedTime)} でした！</p>
                <button class="restart-button" @click=${() => this.prepareNewGame(true)}>もう一度プレイ</button>
            </div>
        </div>
      `;
  }

  renderGameContent() {
    if (this.gridTiles.length === 0) {
        return html`
            <div class="loader-container">
                <div class="loader"></div>
            </div>`;
    }
    return html`
        <div class="main-panel">
          <div class="kanji-grid">
            ${this.gridTiles.map((tile, index) => html`
              <div 
                class="kanji-tile ${classMap({
                  selected: tile.state === 'selected',
                  used: tile.state === 'used',
                  shake: this.incorrectGuess && tile.state === 'selected',
                  correct: this.correctGuessIndexes.includes(index),
                  hint: this.hintedIndexes.includes(index),
                })}"
                @click=${() => this.handleTileClick(index)}
              >
                ${tile.char}
              </div>
            `)}
          </div>
        </div>
        <div class="info-panel">
            <div class="info-header">
                <div class="stat">
                    <span class="stat-label">タイム</span>
                    <span class="${classMap({ 'time-penalty-throb': this.timePenaltyApplied })}">
                        ${this.formatTime(this.elapsedTime)}
                    </span>
                </div>
                <div class="stat">
                    <span class="stat-label">見つけた数</span>
                    <span>${this.foundSolutions.length} / ${TOTAL_SOLUTIONS}</span>
                </div>
            </div>
            <ul class="found-list">
              ${this.foundSolutions.map(sol => html`
                <li class="found-item">
                  <div class="idiom">${sol.idiom}</div>
                  <div class="reading">${sol.reading}</div>
                </li>
              `)}
            </ul>
            <button 
                class="hint-button" 
                @click=${this.handleHintClick}
                .disabled=${this.gameState !== 'playing' || this.hintedIndexes.length > 0 || this.foundSolutions.length === TOTAL_SOLUTIONS}
            >
                ヒントを見る (+60秒)
            </button>
        </div>
    `;
  }

  renderOverlay() {
    if (this.gameState === 'start') return this.renderStartScreen();
    if (this.gameState === 'finished') return this.renderFinishedScreen();
    return null;
  }

  render() {
    const isOverlayVisible = this.gameState === 'start';
    
    return html`
      <div class="game-layout ${classMap({ blurred: isOverlayVisible })}">
        ${this.renderGameContent()}
      </div>
      ${this.renderOverlay()}
    `;
  }
}
