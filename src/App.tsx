import React, { useState, useEffect, useRef } from 'react';
import { 
  useFlip7, 
  CARD_TYPES,
  Card
} from './hooks/useFlip7';
import { 
  Play, 
  RotateCcw, 
  HelpCircle, 
  Trophy, 
  Plus, 
  Trash2, 
  Shield, 
  Activity
} from 'lucide-react';
import './App.css';

// SVG icons for action card rendering
interface ActionIconProps {
  value: string | number;
  size?: number;
}

const ActionIcon: React.FC<ActionIconProps> = ({ value, size = 20 }) => {
  const style = { fontSize: `${size}px`, lineHeight: 1 };
  switch (value) {
    case 'freeze':
      return <span style={{ ...style, color: '#60a5fa' }}>❄️</span>;
    case 'flip_three':
      return <span style={{ ...style, color: '#f43f5e' }}>💥</span>;
    case 'second_chance':
      return <span style={{ ...style, color: '#00f5d4' }}>🛡️</span>;
    default:
      return null;
  }
};

const numberWords: Record<number, string> = {
  0: 'ZERO',
  1: 'ONE',
  2: 'TWO',
  3: 'THREE',
  4: 'FOUR',
  5: 'FIVE',
  6: 'SIX',
  7: 'SEVEN',
  8: 'EIGHT',
  9: 'NINE',
  10: 'TEN',
  11: 'ELEVEN',
  12: 'TWELVE'
};

const getCardWord = (card: Card): string => {
  if (card.type === CARD_TYPES.NUMBER) {
    return numberWords[card.value as number] || '';
  }
  if (card.type === CARD_TYPES.MODIFIER) {
    return 'MODIFIER';
  }
  if (card.type === CARD_TYPES.MULTIPLIER) {
    return 'MULTIPLIER';
  }
  if (card.type === CARD_TYPES.ACTION) {
    return card.name.toUpperCase();
  }
  return '';
};

interface SetupPlayer {
  name: string;
  isAI: boolean;
  avatar: string;
  color: string;
}

function App() {
  const {
    gameState,
    players,
    targetScore,
    roundNumber,
    deck,
    discardPile,
    roundPlayers,
    currentPlayerIdx,
    gameLog,
    winner,
    actionCardInPlay,
    flipThreeState,
    startGame,
    startNextRound,
    resetGame,
    hit,
    stay,
    resolveActionCard,
    getUniqueNumbersCount
  } = useFlip7();

  // Local state for setup
  const [setupPlayers, setSetupPlayers] = useState<SetupPlayer[]>([
    { name: 'Alice', isAI: false, avatar: '🦊', color: '#ec4899' },
    { name: 'Robo-Dealer', isAI: true, avatar: '🤖', color: '#9d4edd' },
    { name: 'Bob', isAI: false, avatar: '🐼', color: '#00f5d4' }
  ]);
  const [setupTargetScore, setSetupTargetScore] = useState<number>(200);
  const [showRules, setShowRules] = useState<boolean>(false);

  // Scroll to bottom of game logs when updated
  const logListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (logListRef.current) {
      logListRef.current.scrollTop = 0; // logs are pre-pended, so top is newest
    }
  }, [gameLog]);

  // Handle adding players in setup
  const handleAddPlayer = () => {
    if (setupPlayers.length >= 6) return;
    const avatars = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐨', '🐙', '🦖'];
    const colors = ['#ec4899', '#00f5d4', '#ffb703', '#3b82f6', '#10b981', '#a855f7', '#f43f5e', '#14b8a6'];
    const randomAvatar = avatars[Math.floor(Math.random() * avatars.length)];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    
    setSetupPlayers([
      ...setupPlayers,
      { 
        name: `Player ${setupPlayers.length + 1}`, 
        isAI: false, 
        avatar: randomAvatar, 
        color: randomColor 
      }
    ]);
  };

  // Handle removing players in setup
  const handleRemovePlayer = (idx: number) => {
    if (setupPlayers.length <= 2) return;
    setSetupPlayers(setupPlayers.filter((_, i) => i !== idx));
  };

  // Handle updates in setup player fields
  const handleUpdatePlayer = <K extends keyof SetupPlayer>(idx: number, field: K, value: SetupPlayer[K]) => {
    const updated = setupPlayers.map((p, i) => {
      if (i === idx) {
        return { ...p, [field]: value };
      }
      return p;
    });
    setSetupPlayers(updated);
  };

  // On starts setup click
  const handleStartGame = () => {
    startGame(setupPlayers, setupTargetScore);
  };

  const activePlayer = players[currentPlayerIdx];
  const activeRoundPlayer = activePlayer ? roundPlayers.find(p => p.playerId === activePlayer.id) : null;

  // Determine if action controls should be visible
  const showControls = !activePlayer?.isAI && !actionCardInPlay && !flipThreeState && gameState === 'playing';

  return (
    <div className="app-container">
      {/* HEADER BANNER */}
      <header className="app-header">
        <div className="brand-section">
          <span className="brand-logo">FLIP 7</span>
          <span className="brand-badge">Press Your Luck</span>
        </div>
        {gameState !== 'setup' && (
          <div className="round-info">
            Round: <span className="round-highlight">{roundNumber}</span> | Target: <span className="round-highlight">{targetScore} pts</span>
          </div>
        )}
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button 
            onClick={() => setShowRules(true)}
            className="btn-stay" 
            style={{ padding: '0.4rem 0.8rem', minWidth: 'auto', display: 'flex', gap: '0.25rem', alignItems: 'center' }}
          >
            <HelpCircle size={16} /> Rules
          </button>
          {gameState !== 'setup' && (
            <button 
              onClick={resetGame}
              className="btn-stay" 
              style={{ padding: '0.4rem 0.8rem', minWidth: 'auto', display: 'flex', gap: '0.25rem', alignItems: 'center', borderColor: 'var(--danger-glow)' }}
            >
              <RotateCcw size={16} /> Quit
            </button>
          )}
        </div>
      </header>

      {/* SETUP SCREEN */}
      {gameState === 'setup' && (
        <main className="setup-screen">
          <h2 className="setup-title">Setup New Game</h2>
          <p className="setup-subtitle">Gather your friends or play against the AI dealers!</p>

          <div className="setup-grid">
            <div className="form-group">
              <label>Target Score (First to reach wins)</label>
              <select 
                value={setupTargetScore} 
                onChange={(e) => setSetupTargetScore(Number(e.target.value))}
                className="setup-select"
              >
                <option value={100}>100 Points (Short Game)</option>
                <option value={200}>200 Points (Standard Game)</option>
                <option value={300}>300 Points (Long Game)</option>
              </select>
            </div>

            <div className="form-group">
              <label>Players (2 - 6 Players)</label>
              <div className="players-config-list">
                {setupPlayers.map((player, idx) => (
                  <div key={idx} className="player-config-item">
                    <input 
                      type="text" 
                      value={player.name}
                      onChange={(e) => handleUpdatePlayer(idx, 'name', e.target.value)}
                      className="setup-input"
                      placeholder="Player Name"
                    />
                    <select
                      value={player.isAI ? 'ai' : 'human'}
                      onChange={(e) => handleUpdatePlayer(idx, 'isAI', e.target.value === 'ai')}
                      className="setup-select"
                    >
                      <option value="human">👤 Human</option>
                      <option value="ai">🤖 AI Bot</option>
                    </select>
                    
                    <button 
                      type="button"
                      className="avatar-selector"
                      onClick={() => {
                        const avatars = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐨', '🐙', '🦖', '🦄', '🧙', '👽', '😎'];
                        const curIdx = avatars.indexOf(player.avatar);
                        const nextAvatar = avatars[(curIdx + 1) % avatars.length];
                        handleUpdatePlayer(idx, 'avatar', nextAvatar);
                      }}
                    >
                      {player.avatar}
                    </button>

                    <input 
                      type="color" 
                      value={player.color}
                      onChange={(e) => handleUpdatePlayer(idx, 'color', e.target.value)}
                      className="color-dot-picker"
                      style={{ backgroundColor: player.color }}
                    />

                    {setupPlayers.length > 2 && (
                      <button 
                        onClick={() => handleRemovePlayer(idx)}
                        className="btn-remove"
                        title="Remove Player"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {setupPlayers.length < 6 && (
              <button 
                onClick={handleAddPlayer} 
                className="btn-add-player"
              >
                <Plus size={18} /> Add Player
              </button>
            )}

            <button onClick={handleStartGame} className="btn-primary">
              <Play size={18} style={{ marginRight: '0.5rem' }} /> Start Game
            </button>
          </div>
        </main>
      )}

      {/* GAMEPLAY SCREEN */}
      {gameState === 'playing' && (
        <main className="game-grid">
          {/* SIDEBAR */}
          <div className="game-sidebar">
            <div className="sidebar-panel">
              <div className="panel-title"><Trophy size={16} /> Leaderboard</div>
              <div className="players-list">
                {players.map((p) => {
                  const rp = roundPlayers.find(rp => rp.playerId === p.id);
                  const isCurrent = p.id === activePlayer?.id;
                  const isBusted = rp?.status === 'busted';
                  const isStayed = rp?.status === 'stayed';
                  const isFrozen = rp?.status === 'frozen';
                  
                  return (
                    <div 
                      key={p.id} 
                      className={`player-score-card ${isCurrent ? 'active' : ''}`}
                    >
                      <div className="player-badge-color" style={{ backgroundColor: p.color }}></div>
                      <span className="player-card-avatar">{p.avatar}</span>
                      <div className="player-card-info">
                        <div className="player-card-name">
                          {p.name}
                          {p.isAI && <span className="player-ai-tag">AI</span>}
                        </div>
                        <div className="player-card-status">
                          {isBusted && <span className="status-busted">Busted</span>}
                          {isStayed && <span className="status-stayed">Stayed</span>}
                          {isFrozen && <span className="status-frozen">Frozen</span>}
                          {!isBusted && !isStayed && !isFrozen && <span className="status-active">Active</span>}
                        </div>
                      </div>
                      <div className="player-card-scores">
                        <span className="score-main">{p.score} pts</span>
                        <span className="score-round">+{isBusted ? 0 : (rp ? rp.roundScore : 0)} this round</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="sidebar-panel">
              <div className="panel-title"><Activity size={16} /> Game Feed</div>
              <div className="log-console">
                <div className="log-list" ref={logListRef}>
                  {gameLog.map((log, idx) => (
                    <div key={idx} className={`log-item ${log.type}`}>
                      <span className="log-time">{log.time}</span>
                      <span className="log-text">{log.text}</span>
                    </div>
                  ))}
                  {gameLog.length === 0 && (
                    <div className="discard-empty-text">No actions logged yet.</div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* MAIN BOARD */}
          <div className="board-main">
            <div className="center-deck-area">
              <div className="deck-row-interactive">
                <div 
                  className="deck-3d-pile"
                  onClick={() => {
                    if (!activePlayer?.isAI) {
                      hit();
                    }
                  }}
                >
                  <div className="deck-card-layer"></div>
                  <div className="deck-card-layer"></div>
                  <div className="deck-card-layer"></div>
                  <div className="deck-card-layer">
                    <div className="deck-card-pattern">
                      <div className="deck-logo">F7</div>
                      <div className="deck-count">{deck.length} Left</div>
                    </div>
                  </div>
                </div>

                <div className="discard-pile-view">
                  {discardPile.length > 0 ? (
                    (() => {
                      const topCard = discardPile[discardPile.length - 1];
                      const isAct = topCard.type === CARD_TYPES.ACTION;
                      return (
                        <div className={`flip7-card card-${topCard.type} value-${topCard.value}`}>
                          <div className="flip7-card-type-icon">
                            {isAct ? 'ACTION' : (topCard.type === CARD_TYPES.MULTIPLIER ? '⭐' : '➕')}
                          </div>
                          <div className="flip7-card-value">
                            {isAct ? (
                              <ActionIcon value={topCard.value} size={32} />
                            ) : topCard.type === CARD_TYPES.MULTIPLIER ? (
                              `x${topCard.value}`
                            ) : (
                              topCard.name
                            )}
                          </div>
                          <div className="flip7-card-word">
                            {getCardWord(topCard)}
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="discard-empty-text">Discard Pile Empty</div>
                  )}
                </div>
              </div>

              <div className="game-instructions-banner">
                {flipThreeState ? (
                  <>
                    <div className="loader-pulse"></div>
                    <div>
                      Flip Three Active: <strong>{players.find(p => p.id === flipThreeState.targetPlayerId)?.name}</strong> drawing card {flipThreeState.cardsDrawn + 1} of 3...
                    </div>
                  </>
                ) : actionCardInPlay ? (
                  <>
                    <div className="loader-pulse" style={{ backgroundColor: 'var(--warning)' }}></div>
                    <div>
                      <strong>{players.find(p => p.id === actionCardInPlay.sourcePlayerId)?.name}</strong> drawn an Action Card: <strong>{actionCardInPlay.card.name}</strong>. Resolving target...
                    </div>
                  </>
                ) : activePlayer?.isAI ? (
                  <>
                    <div className="loader-pulse"></div>
                    <div>
                      🤖 <strong>{activePlayer.name} (AI)</strong> is contemplating next move...
                    </div>
                  </>
                ) : (
                  <>
                    <div className="loader-pulse" style={{ backgroundColor: 'var(--secondary)' }}></div>
                    <div>
                      👉 <strong>Your Turn, {activePlayer?.name}!</strong> Choose to <strong>HIT</strong> or <strong>STAY</strong>.
                    </div>
                  </>
                )}
              </div>

              {/* Action Buttons for Humans - kept in DOM with visibility style to prevent div height collapsing */}
              <div 
                className="board-action-controls"
                style={{
                  visibility: showControls ? 'visible' : 'hidden',
                  pointerEvents: showControls ? 'auto' : 'none',
                  minHeight: '44px' // Ensure a stable minimum height
                }}
              >
                <button 
                  onClick={hit} 
                  className="btn-control btn-hit"
                >
                  HIT
                </button>
                <button 
                  onClick={stay} 
                  className="btn-control btn-stay"
                  disabled={activeRoundPlayer?.cards.length === 0}
                >
                  STAY
                </button>
              </div>
            </div>

            <div className="players-board-grid">
              {roundPlayers.map((rp) => {
                const player = players.find(p => p.id === rp.playerId);
                if (!player) return null;

                const isCurrent = player.id === activePlayer?.id;
                const isBusted = rp.status === 'busted';
                const isStayed = rp.status === 'stayed';
                const isFrozen = rp.status === 'frozen';
                
                const uniqueNumCount = getUniqueNumbersCount(rp.cards);
                
                return (
                  <div 
                    key={rp.playerId} 
                    className={`player-board-panel ${isCurrent ? 'active' : ''} ${isBusted ? 'busted' : ''}`}
                  >
                    {isBusted && (
                      <div className="player-status-overlay">
                        <div className="overlay-status-icon">💀</div>
                        <div className="overlay-status-text overlay-busted">BUSTED</div>
                      </div>
                    )}
                    {isStayed && (
                      <div className="player-status-overlay">
                        <div className="overlay-status-icon">🏦</div>
                        <div className="overlay-status-text overlay-stayed">STAYED ({rp.roundScore} pts)</div>
                      </div>
                    )}
                    {isFrozen && (
                      <div className="player-status-overlay">
                        <div className="overlay-status-icon">❄️</div>
                        <div className="overlay-status-text overlay-frozen">FROZEN ({rp.roundScore} pts)</div>
                      </div>
                    )}

                    <div className="player-board-header">
                      <div className="player-board-user">
                        <span className="player-board-avatar">{player.avatar}</span>
                        <span className="player-board-name">
                          {player.name} {player.isAI && '🤖'}
                        </span>
                      </div>
                      <div className="player-board-stats">
                        <span className="player-board-score">
                          {rp.roundScore}
                        </span>
                        <span className="player-board-score-desc">pts</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <span>Unique Cards: <strong>{uniqueNumCount} / 7</strong></span>
                      {rp.cards.some(c => c.value === 'second_chance') && (
                        <span style={{ color: 'var(--secondary)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                          <Shield size={10} /> Active Shield
                        </span>
                      )}
                    </div>

                    <div className="cards-row-display">
                      {rp.cards.map((card, cIdx) => (
                        <div 
                          key={`${card.id}-${cIdx}`} 
                          className={`flip7-card card-${card.type} value-${card.value}`}
                          title={card.desc}
                        >
                          <div className="flip7-card-type-icon">
                            {card.type === CARD_TYPES.ACTION ? (
                              'ACTION'
                            ) : (
                              card.type === CARD_TYPES.MULTIPLIER ? '⭐' : '➕'
                            )}
                          </div>
                          <div className="flip7-card-value">
                            {card.type === CARD_TYPES.ACTION ? (
                              <ActionIcon value={card.value} size={28} />
                            ) : card.type === CARD_TYPES.MULTIPLIER ? (
                              `x${card.value}`
                            ) : (
                              card.name
                            )}
                          </div>
                          <div className="flip7-card-word">
                            {getCardWord(card)}
                          </div>
                        </div>
                      ))}
                      {rp.cards.length === 0 && (
                        <div className="discard-empty-text" style={{ fontSize: '0.75rem' }}>No cards drawn.</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* ROUND END BREAKDOWN SCREEN */}
      {gameState === 'round_end' && (
        <main className="round-summary-card">
          <h2 className="setup-title">Round {roundNumber} Summary</h2>
          <p className="setup-subtitle">Scores are banked! Let's see the standings.</p>

          <div className="summary-table-wrapper">
            <table className="summary-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Status</th>
                  <th>Formula Details</th>
                  <th>Round Gain</th>
                  <th>New Total</th>
                </tr>
              </thead>
              <tbody>
                {roundPlayers.map((rp) => {
                  const p = players.find(p => p.id === rp.playerId);
                  if (!p) return null;

                  const isBusted = rp.status === 'busted';
                  
                  const numberCards = rp.cards.filter(c => c.type === CARD_TYPES.NUMBER);
                  const modifierCards = rp.cards.filter(c => c.type === CARD_TYPES.MODIFIER);
                  const multiplierCard = rp.cards.find(c => c.type === CARD_TYPES.MULTIPLIER);
                  
                  const sumNumbers = numberCards.reduce((sum, card) => sum + (card.value as number), 0);
                  const multiplier = multiplierCard ? (multiplierCard.value as number) : 1;
                  const sumModifiers = modifierCards.reduce((sum, card) => sum + (card.value as number), 0);
                  
                  const uniqueNumbers = new Set(numberCards.map(c => c.value));
                  const hasFlip7 = uniqueNumbers.size >= 7;
                  const bonus = hasFlip7 ? 15 : 0;

                  let formulaStr = 'Busted (0 points)';
                  if (!isBusted) {
                    formulaStr = `(${sumNumbers} nums`;
                    if (multiplierCard) formulaStr += ` * ${multiplier}x`;
                    formulaStr += `)`;
                    if (sumModifiers > 0) formulaStr += ` + ${sumModifiers} mods`;
                    if (bonus > 0) formulaStr += ` + ${bonus} Flip 7 bonus`;
                  }

                  return (
                    <tr key={rp.playerId}>
                      <td>
                        <div className="summary-player">
                          <span>{p.avatar}</span>
                          <span>{p.name} {p.isAI && '🤖'}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`player-card-status status-${rp.status}`}>
                          {rp.status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <span className="summary-math">{formulaStr}</span>
                      </td>
                      <td>
                        <span className="summary-score-increase">+{rp.roundScore}</span>
                      </td>
                      <td>
                        <span className="summary-total-score">{p.score} pts</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <button onClick={startNextRound} className="btn-primary">
            Next Round <Play size={16} style={{ marginLeft: '0.5rem', display: 'inline' }} />
          </button>
        </main>
      )}

      {/* GAME OVER SCREEN */}
      {gameState === 'game_over' && (
        <main className="podium-screen">
          <div className="crown-icon">👑</div>
          <h2 className="winner-banner-title">Victory!</h2>
          <p className="winner-banner-subtitle">
            <strong>{winner?.name}</strong> has crossed the target of {targetScore} points and won the game!
          </p>

          <div className="podium-scores-list">
            {players
              .sort((a, b) => b.score - a.score)
              .map((p, idx) => (
                <div 
                  key={p.id} 
                  className={`podium-item ${idx === 0 ? 'first-place' : ''}`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: '700', color: idx === 0 ? 'var(--warning)' : 'var(--text-muted)' }}>
                      #{idx + 1}
                    </span>
                    <span>{p.avatar}</span>
                    <span style={{ fontWeight: '600' }}>{p.name} {p.isAI && '🤖'}</span>
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', color: idx === 0 ? 'var(--warning)' : 'white' }}>
                    {p.score} pts
                  </span>
                </div>
              ))}
          </div>

          <button onClick={resetGame} className="btn-primary">
            Play Again <RotateCcw size={16} style={{ marginLeft: '0.5rem', display: 'inline' }} />
          </button>
        </main>
      )}

      {/* ACTION CARD TARGET CHOOSER MODAL */}
      {actionCardInPlay && !players.find(p => p.id === actionCardInPlay.sourcePlayerId)?.isAI && (
        <div className="overlay-modal-container">
          <div className="action-choice-dialog">
            <div className="dialog-header">
              <h3 className="dialog-title">
                <ActionIcon value={actionCardInPlay.card.value} /> {actionCardInPlay.card.name} Drawn!
              </h3>
              <p className="dialog-desc">
                {actionCardInPlay.card.desc}
              </p>
            </div>
            
            <div className="dialog-targets-list">
              {roundPlayers
                .filter(rp => rp.status === 'active')
                .map(rp => {
                  const p = players.find(pl => pl.id === rp.playerId);
                  if (!p) return null;
                  
                  const hasSecondChance = rp.cards.some(c => c.type === CARD_TYPES.ACTION && c.value === 'second_chance');
                  const isSecChance = actionCardInPlay.card.value === 'second_chance';
                  const disabled = isSecChance && hasSecondChance;

                  return (
                    <button 
                      key={p.id}
                      onClick={() => resolveActionCard(p.id)}
                      className="btn-target-choice"
                      disabled={disabled}
                    >
                      <div className="target-info">
                        <span className="target-avatar">{p.avatar}</span>
                        <span className="target-name">{p.name} {p.isAI && '🤖'}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span className="target-stats">Round Score:</span>
                        <span className="target-score-bubble">{rp.roundScore}</span>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* RULES MODAL */}
      {showRules && (
        <div className="overlay-modal-container" onClick={() => setShowRules(false)}>
          <div className="action-choice-dialog" style={{ maxWidth: '600px', cursor: 'default' }} onClick={(e) => e.stopPropagation()}>
            <div className="dialog-header">
              <h3 className="dialog-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <HelpCircle size={22} style={{ color: 'var(--primary)' }} /> How to Play Flip 7
              </h3>
              <p className="dialog-desc">Read the rules and strategies for the game.</p>
            </div>
            <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', paddingRight: '0.5rem', textAlign: 'left', fontSize: '0.9rem', lineHeight: '1.5' }}>
              <div>
                <h4 style={{ color: 'var(--secondary)', margin: '0 0 0.25rem' }}>Goal</h4>
                <p style={{ margin: '0' }}>Be the first player to reach <strong>{targetScore} points</strong> across multiple rounds.</p>
              </div>

              <div>
                <h4 style={{ color: 'var(--secondary)', margin: '0 0 0.25rem' }}>Gameplay Loop</h4>
                <p style={{ margin: '0' }}>Each player is dealt 1 card face-up. Players take turns in clockwise order. On your turn, you make one decision: **HIT** (flip a card) or **STAY** (bank your current points and exit the round).</p>
                <p style={{ margin: '0.5rem 0 0' }}>If you choose to **HIT**, you draw one card. If it is a number card you already have in front of you, you **BUST** and score 0 for the round!</p>
              </div>

              <div>
                <h4 style={{ color: 'var(--secondary)', margin: '0 0 0.25rem' }}>Action Cards</h4>
                <p style={{ margin: '0' }}>Action cards take effect immediately when drawn. The player drawing them decides which active player to target:</p>
                <ul style={{ margin: '0.25rem 0', paddingLeft: '1.25rem' }}>
                  <li><strong>Freeze:</strong> Force a player to immediately bank their points and stay.</li>
                  <li><strong>Flip Three:</strong> Force a player to flip three additional cards one-by-one. If they bust during this, it stops immediately. Actions drawn during this are set aside and resolved after.</li>
                  <li><strong>Second Chance:</strong> Safe card held by a player. If they flip a duplicate, the Second Chance and duplicate are discarded, saving them from busting. (Limit: 1 per player).</li>
                </ul>
              </div>

              <div>
                <h4 style={{ color: 'var(--secondary)', margin: '0 0 0.25rem' }}>Score Calculations</h4>
                <p style={{ margin: '0' }}>At the end of a round (when everyone stays, busts, or someone hits Flip 7):</p>
                <p style={{ margin: '0.25rem 0' }}><code>Round Score = (Sum of number cards * Multipliers) + Point Modifiers + Flip 7 Bonus</code></p>
                <ul style={{ margin: '0.25rem 0', paddingLeft: '1.25rem' }}>
                  <li><strong>x2 Multiplier:</strong> Doubles the sum of numbers before modifiers are added.</li>
                  <li><strong>+2, +4, +6, +8, +10 Modifiers:</strong> Added flat to the total.</li>
                  <li><strong>Flip 7 Bonus:</strong> Collecting 7 unique number cards ends the round immediately, and gives that player a **15-point bonus**.</li>
                </ul>
              </div>
            </div>
            <button className="btn-primary" onClick={() => setShowRules(false)} style={{ marginTop: '0.5rem' }}>
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
