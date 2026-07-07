import { useState, useEffect, useCallback } from 'react';
import { playSound } from '../utils/sounds';

export const CARD_TYPES = {
  NUMBER: 'number' as const,
  ACTION: 'action' as const,
  MODIFIER: 'modifier' as const,
  MULTIPLIER: 'multiplier' as const
};

export interface Card {
  id: string;
  type: 'number' | 'action' | 'modifier' | 'multiplier';
  value: number | string;
  name: string;
  desc: string;
}

export interface Player {
  id: string;
  name: string;
  isAI: boolean;
  avatar: string;
  color: string;
  score: number;
}

export interface RoundPlayer {
  playerId: string;
  cards: Card[];
  status: 'active' | 'stayed' | 'busted' | 'frozen';
  secondChanceUsed: boolean;
  roundScore: number;
}

export interface ActionCardInPlay {
  card: Card;
  sourcePlayerId: string;
  step: 'select_target' | 'resolving';
  deferredQueue?: Card[];
}

export interface FlipThreeState {
  targetPlayerId: string;
  cardsDrawn: number;
  deferredActions: Card[];
}

export interface LogEntry {
  time: string;
  text: string;
  type: string;
}

export const createDeck = (): Card[] => {
  const deck: Card[] = [];
  let cardId = 0;

  // 1. Numbers 0-12
  // 0: 1 card
  deck.push({
    id: `num-0-${cardId++}`,
    type: CARD_TYPES.NUMBER,
    value: 0,
    name: '0',
    desc: 'Worth 0 points, but counts as a unique number for Flip 7.'
  });
  // 1 to 12
  for (let val = 1; val <= 12; val++) {
    for (let count = 0; count < val; count++) {
      deck.push({
        id: `num-${val}-${cardId++}`,
        type: CARD_TYPES.NUMBER,
        value: val,
        name: val.toString(),
        desc: `Worth ${val} points. Duplicate will cause a bust.`
      });
    }
  }

  // 2. Action Cards
  // Freeze: 3 cards
  for (let i = 0; i < 3; i++) {
    deck.push({
      id: `act-freeze-${cardId++}`,
      type: CARD_TYPES.ACTION,
      value: 'freeze',
      name: 'Freeze',
      desc: 'Force any active player to stay and bank their current points.'
    });
  }
  // Flip Three: 3 cards
  for (let i = 0; i < 3; i++) {
    deck.push({
      id: `act-flip_three-${cardId++}`,
      type: CARD_TYPES.ACTION,
      value: 'flip_three',
      name: 'Flip Three',
      desc: 'Force any active player to flip three additional cards, one by one.'
    });
  }
  // Second Chance: 3 cards
  for (let i = 0; i < 3; i++) {
    deck.push({
      id: `act-sec_chance-${cardId++}`,
      type: CARD_TYPES.ACTION,
      value: 'second_chance',
      name: 'Second Chance',
      desc: 'Protects a player from their next duplicate bust. Discarded upon use.'
    });
  }

  // 3. Modifiers (6 total)
  // x2 Multiplier: 1 card
  deck.push({
    id: `mod-mult-2-${cardId++}`,
    type: CARD_TYPES.MULTIPLIER,
    value: 2,
    name: 'x2 Multiplier',
    desc: 'Doubles the sum of all number cards in your row at the end of the round.'
  });
  // Addition modifiers (+2, +4, +6, +8, +10): 1 card each
  const modValues = [2, 4, 6, 8, 10];
  modValues.forEach(val => {
    deck.push({
      id: `mod-add-${val}-${cardId++}`,
      type: CARD_TYPES.MODIFIER,
      value: val,
      name: `+${val}`,
      desc: `Adds ${val} points to your total round score.`
    });
  });

  return deck;
};

export const shuffleDeck = (deck: Card[]): Card[] => {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

export const calculatePlayerRoundScore = (cards: Card[]): number => {
  const numberCards = cards.filter(c => c.type === CARD_TYPES.NUMBER);
  const modifierCards = cards.filter(c => c.type === CARD_TYPES.MODIFIER);
  const multiplierCard = cards.find(c => c.type === CARD_TYPES.MULTIPLIER);
  
  const sumNumbers = numberCards.reduce((sum, card) => sum + (card.value as number), 0);
  const multiplier = multiplierCard ? (multiplierCard.value as number) : 1;
  const sumModifiers = modifierCards.reduce((sum, card) => sum + (card.value as number), 0);
  
  // check for Flip 7 bonus
  const uniqueNumbers = new Set(numberCards.map(c => c.value));
  const hasFlip7 = uniqueNumbers.size >= 7;
  const bonus = hasFlip7 ? 15 : 0;
  
  return (sumNumbers * multiplier) + sumModifiers + bonus;
};

export const useFlip7 = () => {
  const [gameState, setGameState] = useState<string>('setup'); // 'setup' | 'playing' | 'round_end' | 'game_over'
  const [players, setPlayers] = useState<Player[]>([]);
  const [targetScore, setTargetScore] = useState<number>(200);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  
  // Game board states
  const [deck, setDeck] = useState<Card[]>([]);
  const [discardPile, setDiscardPile] = useState<Card[]>([]);
  const [roundPlayers, setRoundPlayers] = useState<RoundPlayer[]>([]);
  const [currentPlayerIdx, setCurrentPlayerIdx] = useState<number>(0);
  const [gameLog, setGameLog] = useState<LogEntry[]>([]);
  const [winner, setWinner] = useState<Player | null>(null);
  
  // Special action states
  const [actionCardInPlay, setActionCardInPlay] = useState<ActionCardInPlay | null>(null);
  
  // Flip Three processing state
  const [flipThreeState, setFlipThreeState] = useState<FlipThreeState | null>(null);

  // Game log helper
  const addLog = useCallback((text: string, type = 'info') => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setGameLog(prev => [{ time, text, type }, ...prev].slice(0, 50));
  }, []);

  // Check if player has unique number cards count
  const getUniqueNumbersCount = (cards: Card[]) => {
    return new Set(cards.filter(c => c.type === CARD_TYPES.NUMBER).map(c => c.value)).size;
  };

  // Helper to check if a round is over (no active players left)
  const checkRoundOver = (currentRoundPlayers: RoundPlayer[]) => {
    return currentRoundPlayers.every(p => p.status !== 'active');
  };

  // Scoring and ending the round
  const endRound = (currentRoundPlayers: RoundPlayer[]) => {
    playSound('win');
    setGameState('round_end');

    // Calculate final scores and update permanent players
    const updatedRoundPlayers = currentRoundPlayers.map(rp => {
      const isBusted = rp.status === 'busted';
      const scoreGained = isBusted ? 0 : calculatePlayerRoundScore(rp.cards);
      return {
        ...rp,
        roundScore: scoreGained
      };
    });

    setRoundPlayers(updatedRoundPlayers);

    setPlayers(prevPlayers => {
      const updatedPlayers = prevPlayers.map(p => {
        const rp = updatedRoundPlayers.find(rp => rp.playerId === p.id);
        const scoreGained = rp ? rp.roundScore : 0;
        return {
          ...p,
          score: p.score + scoreGained
        };
      });

      // Check if anyone reached target score
      const winners = updatedPlayers.filter(p => p.score >= targetScore);
      if (winners.length > 0) {
        winners.sort((a, b) => b.score - a.score);
        setWinner(winners[0]);
        setGameState('game_over');
      }

      return updatedPlayers;
    });

    addLog('Round has ended. Review the scores!', 'system');
  };

  // Move turn to the next active player
  const advanceTurn = useCallback((currentRoundPlayers: RoundPlayer[], currentIdx: number, _deckState?: Card[], _discardState?: Card[]) => {
    if (checkRoundOver(currentRoundPlayers)) {
      endRound(currentRoundPlayers);
      return;
    }

    let nextIdx = (currentIdx + 1) % currentRoundPlayers.length;
    let checkedCount = 0;
    while (currentRoundPlayers[nextIdx].status !== 'active' && checkedCount < currentRoundPlayers.length) {
      nextIdx = (nextIdx + 1) % currentRoundPlayers.length;
      checkedCount++;
    }

    setCurrentPlayerIdx(nextIdx);
  }, []);

  // Start a new game
  const startGame = (playersConfig: Omit<Player, 'id' | 'score'>[], scoreGoal = 200) => {
    playSound('success');
    const initialPlayers = playersConfig.map((p, idx) => ({
      id: `player-${idx}`,
      name: p.name || `Player ${idx + 1}`,
      isAI: p.isAI,
      avatar: p.avatar || '👤',
      color: p.color || '#aa3bff',
      score: 0
    }));

    setPlayers(initialPlayers);
    setTargetScore(scoreGoal);
    setRoundNumber(1);
    setWinner(null);
    setGameLog([]);
    
    // Create new deck at the very beginning of the game
    const initialDeck = shuffleDeck(createDeck());
    initRound(initialPlayers, 1, initialDeck, []);
  };

  // Initialize a round
  const initRound = (currentPlayers: Player[], roundNum: number, nextDeck?: Card[], nextDiscard?: Card[]) => {
    let activeDeck = nextDeck || deck;
    let activeDiscard = nextDiscard || discardPile;

    if (!nextDeck) {
      // Round 2 or later: gather cards from previous round's hands and move them to discard pile
      const previousRoundCards = roundPlayers.flatMap(rp => rp.cards);
      activeDiscard = [...activeDiscard, ...previousRoundCards];
      addLog(`Round transition: Moved ${previousRoundCards.length} cards from the board to the discard pile.`, 'system');
    }

    // Players start with 0 cards (empty hand) and must draw
    const initialRoundPlayers = currentPlayers.map(p => {
      return {
        playerId: p.id,
        cards: [] as Card[],
        status: 'active' as const,
        secondChanceUsed: false,
        roundScore: 0
      };
    });

    setDeck(activeDeck);
    setDiscardPile(activeDiscard);
    setRoundPlayers(initialRoundPlayers);
    setCurrentPlayerIdx(0);
    setRoundNumber(roundNum);
    setActionCardInPlay(null);
    setFlipThreeState(null);
    setGameState('playing');

    addLog(`Round ${roundNum} started! Target score is ${targetScore}.`, 'system');
    addLog(`All players start with 0 cards. Let the drawing begin!`, 'info');
  };

  // Start next round
  const startNextRound = () => {
    playSound('click');
    initRound(players, roundNumber + 1);
  };

  // Reset/Restart game completely
  const resetGame = () => {
    playSound('click');
    setGameState('setup');
    setPlayers([]);
    setRoundPlayers([]);
    setDeck([]);
    setDiscardPile([]);
    setGameLog([]);
  };

  // Draw card helper
  const drawCard = (deckState: Card[], discardState: Card[]) => {
    let currentDeck = [...deckState];
    let currentDiscard = [...discardState];

    if (currentDeck.length === 0) {
      if (currentDiscard.length === 0) {
        addLog("Deck and discard pile both empty! Rebuilding deck...", "warning");
        currentDeck = shuffleDeck(createDeck());
      } else {
        addLog("Shuffling the discard pile to form a new deck.", "system");
        currentDeck = shuffleDeck(currentDiscard);
        currentDiscard = [];
      }
    }

    const card = currentDeck.pop()!;
    return { card, newDeck: currentDeck, newDiscard: currentDiscard };
  };

  // Stay action
  const stay = useCallback(() => {
    if (gameState !== 'playing' || actionCardInPlay || flipThreeState) return;

    const activePlayer = players[currentPlayerIdx];
    const rp = roundPlayers.find(p => p.playerId === activePlayer.id);
    if (!rp || rp.cards.length === 0) return; // Cannot stay with 0 cards

    playSound('click');
    
    const updated = roundPlayers.map(p => {
      if (p.playerId === activePlayer.id) {
        addLog(`${activePlayer.name} stayed with ${calculatePlayerRoundScore(p.cards)} points.`, 'stay');
        return { ...p, status: 'stayed' as const };
      }
      return p;
    });

    setRoundPlayers(updated);

    setTimeout(() => {
      advanceTurn(updated, currentPlayerIdx, deck, discardPile);
    }, 0);
  }, [currentPlayerIdx, players, gameState, actionCardInPlay, flipThreeState, deck, discardPile, advanceTurn, addLog, roundPlayers]);

  // Handle busting
  const handleBust = (rp: RoundPlayer, card: Card, activePlayer: Player, _newDiscard?: Card[]) => {
    playSound('bust');
    addLog(`${activePlayer.name} drew a duplicate ${card.name} and busted!`, 'bust');
    
    const updatedCards = [...rp.cards, card];
    
    return {
      ...rp,
      status: 'busted' as const,
      cards: updatedCards,
      roundScore: 0
    };
  };

  // Handle Flip 7 victory
  const handleFlip7 = (rp: RoundPlayer, card: Card, activePlayer: Player, updatedRoundPlayers: RoundPlayer[]) => {
    playSound('success');
    addLog(`${activePlayer.name} achieved FLIP 7! The round ends immediately!`, 'bonus');
    
    const updatedCards = [...rp.cards, card];
    return updatedRoundPlayers.map(tempRp => {
      if (tempRp.playerId === rp.playerId) {
        return {
          ...tempRp,
          cards: updatedCards,
          status: 'stayed' as const,
          roundScore: calculatePlayerRoundScore(updatedCards)
        };
      }
      if (tempRp.status === 'active') {
        return {
          ...tempRp,
          status: 'stayed' as const,
          roundScore: calculatePlayerRoundScore(tempRp.cards)
        };
      }
      return tempRp;
    });
  };

  // Main Hit Logic
  const hit = useCallback(() => {
    if (gameState !== 'playing' || actionCardInPlay || flipThreeState) return;

    playSound('draw');
    const activePlayer = players[currentPlayerIdx];
    const rp = roundPlayers.find(p => p.playerId === activePlayer.id);
    if (!rp || rp.status !== 'active') return;

    const { card, newDeck, newDiscard } = drawCard(deck, discardPile);
    setDeck(newDeck);
    setDiscardPile(newDiscard);

    addLog(`${activePlayer.name} hits and draws: ${card.name} (${card.type}).`, 'info');

    // 1. NUMBER CARD DRAWN
    if (card.type === CARD_TYPES.NUMBER) {
      const hasDuplicate = rp.cards.some(c => c.type === CARD_TYPES.NUMBER && c.value === card.value);

      if (hasDuplicate) {
        const secondChanceCardIdx = rp.cards.findIndex(c => c.type === CARD_TYPES.ACTION && c.value === 'second_chance');

        if (secondChanceCardIdx !== -1) {
          playSound('second_chance');
          addLog(`Second Chance activated! ${activePlayer.name} discarded the duplicate ${card.name} and their Second Chance card.`, 'shield');
          
          const updatedCards = rp.cards.filter((_, idx) => idx !== secondChanceCardIdx);
          const updatedDiscard = [...newDiscard, card, rp.cards[secondChanceCardIdx]];
          
          setDiscardPile(updatedDiscard);
          const nextRoundPlayers = roundPlayers.map(p => {
            if (p.playerId === activePlayer.id) {
              return {
                ...p,
                cards: updatedCards,
                secondChanceUsed: true,
                roundScore: calculatePlayerRoundScore(updatedCards)
              };
            }
            return p;
          });
          setRoundPlayers(nextRoundPlayers);

          setTimeout(() => {
            advanceTurn(nextRoundPlayers, currentPlayerIdx, newDeck, updatedDiscard);
          }, 1000);
        } else {
          // No second chance - BUST!
          const updatedDiscard = [...newDiscard, ...rp.cards, card];
          setDiscardPile(updatedDiscard);
          const nextRoundPlayers = roundPlayers.map(p => {
            if (p.playerId === activePlayer.id) {
              return handleBust(p, card, activePlayer, updatedDiscard);
            }
            return p;
          });
          setRoundPlayers(nextRoundPlayers);

          setTimeout(() => {
            advanceTurn(nextRoundPlayers, currentPlayerIdx, newDeck, updatedDiscard);
          }, 1200);
        }
      } else {
        const updatedCards = [...rp.cards, card];
        const uniqueCount = getUniqueNumbersCount(updatedCards);

        if (uniqueCount >= 7) {
          const scoringPlayers = handleFlip7(rp, card, activePlayer, roundPlayers);
          setRoundPlayers(scoringPlayers);
          setTimeout(() => {
            endRound(scoringPlayers);
          }, 1500);
        } else {
          const nextRoundPlayers = roundPlayers.map(p => {
            if (p.playerId === activePlayer.id) {
              return {
                ...p,
                cards: updatedCards,
                roundScore: calculatePlayerRoundScore(updatedCards)
              };
            }
            return p;
          });
          setRoundPlayers(nextRoundPlayers);

          setTimeout(() => {
            advanceTurn(nextRoundPlayers, currentPlayerIdx, newDeck, newDiscard);
          }, 1000);
        }
      }
    } 
    // 2. MODIFIER or MULTIPLIER CARD DRAWN
    else if (card.type === CARD_TYPES.MODIFIER || card.type === CARD_TYPES.MULTIPLIER) {
      const updatedCards = [...rp.cards, card];
      const nextRoundPlayers = roundPlayers.map(p => {
        if (p.playerId === activePlayer.id) {
          return {
            ...p,
            cards: updatedCards,
            roundScore: calculatePlayerRoundScore(updatedCards)
          };
        }
        return p;
      });
      setRoundPlayers(nextRoundPlayers);

      setTimeout(() => {
        advanceTurn(nextRoundPlayers, currentPlayerIdx, newDeck, newDiscard);
      }, 1000);
    } 
    // 3. ACTION CARD DRAWN
    else if (card.type === CARD_TYPES.ACTION) {
      playSound('action');
      addLog(`Action Card Drawn! ${activePlayer.name} must choose a target for ${card.name}.`, 'action');
      setActionCardInPlay({
        card,
        sourcePlayerId: activePlayer.id,
        step: 'select_target'
      });
    }
  }, [currentPlayerIdx, roundPlayers, players, deck, discardPile, gameState, actionCardInPlay, flipThreeState, advanceTurn, addLog]);

  // resolveActionCard handles action resolution below

  // Process Flip Three Draw ticks
  const processFlipThreeDraw = useCallback((currentDeck: Card[], currentDiscard: Card[]) => {
    if (!flipThreeState) return;

    const { targetPlayerId, cardsDrawn, deferredActions } = flipThreeState;
    const targetPlayer = players.find(p => p.id === targetPlayerId);
    const rp = roundPlayers.find(p => p.playerId === targetPlayerId);

    if (!targetPlayer || !rp || rp.status !== 'active') {
      setFlipThreeState(null);
      advanceTurn(roundPlayers, currentPlayerIdx, currentDeck, currentDiscard);
      return;
    }

    playSound('draw');
    const { card, newDeck, newDiscard } = drawCard(currentDeck, currentDiscard);
    setDeck(newDeck);
    setDiscardPile(newDiscard);

    addLog(`[Flip Three] ${targetPlayer.name} flips card ${cardsDrawn + 1}: ${card.name} (${card.type}).`, 'info');

    // Case 1: ACTION CARD DRAWN - Set aside to resolve later
    if (card.type === CARD_TYPES.ACTION) {
      playSound('action');
      addLog(`[Flip Three] Action Card ${card.name} set aside.`, 'action');
      const nextDeferred = [...deferredActions, card];
      
      const nextCardsDrawn = cardsDrawn + 1;
      if (nextCardsDrawn >= 3) {
        setFlipThreeState(null);
        resolveDeferredActions(targetPlayerId, nextDeferred, newDeck, newDiscard);
      } else {
        setFlipThreeState({
          targetPlayerId,
          cardsDrawn: nextCardsDrawn,
          deferredActions: nextDeferred
        });
      }
    } 
    // Case 2: NUMBER CARD DRAWN - Check duplicate, bust, or Flip 7
    else if (card.type === CARD_TYPES.NUMBER) {
      const hasDuplicate = rp.cards.some(c => c.type === CARD_TYPES.NUMBER && c.value === card.value);

      if (hasDuplicate) {
        const secondChanceCardIdx = rp.cards.findIndex(c => c.type === CARD_TYPES.ACTION && c.value === 'second_chance');

        if (secondChanceCardIdx !== -1) {
          playSound('second_chance');
          addLog(`[Flip Three] Second Chance saves ${targetPlayer.name}! Discarded duplicate ${card.name} and Second Chance.`, 'shield');
          
          const updatedCards = rp.cards.filter((_, idx) => idx !== secondChanceCardIdx);
          const finalDiscard = [...newDiscard, card, rp.cards[secondChanceCardIdx]];
          setDiscardPile(finalDiscard);

          const nextRoundPlayers = roundPlayers.map(p => {
            if (p.playerId === targetPlayerId) {
              return {
                ...p,
                cards: updatedCards,
                secondChanceUsed: true,
                roundScore: calculatePlayerRoundScore(updatedCards)
              };
            }
            return p;
          });
          setRoundPlayers(nextRoundPlayers);

          const nextCardsDrawn = cardsDrawn + 1;
          if (nextCardsDrawn >= 3) {
            setFlipThreeState(null);
            setTimeout(() => {
              resolveDeferredActions(targetPlayerId, deferredActions, newDeck, finalDiscard);
            }, 1200);
          } else {
            setFlipThreeState({
              targetPlayerId,
              cardsDrawn: nextCardsDrawn,
              deferredActions
            });
          }
        } else {
          addLog(`[Flip Three] Duplicate card causes a BUST! Flip Three stops.`, 'bust');
          playSound('bust');
          
          const finalDiscard = [...newDiscard, ...rp.cards, card];
          setDiscardPile(finalDiscard);
          setFlipThreeState(null);

          const nextRoundPlayers = roundPlayers.map(p => {
            if (p.playerId === targetPlayerId) {
              return handleBust(p, card, targetPlayer, finalDiscard);
            }
            return p;
          });
          setRoundPlayers(nextRoundPlayers);

          setTimeout(() => {
            advanceTurn(nextRoundPlayers, currentPlayerIdx, newDeck, finalDiscard);
          }, 1200);
        }
      } else {
        const updatedCards = [...rp.cards, card];
        const uniqueCount = getUniqueNumbersCount(updatedCards);

        if (uniqueCount >= 7) {
          setFlipThreeState(null);
          const scoringPlayers = handleFlip7(rp, card, targetPlayer, roundPlayers);
          setRoundPlayers(scoringPlayers);
          setTimeout(() => {
            endRound(scoringPlayers);
          }, 1500);
        } else {
          const nextRoundPlayers = roundPlayers.map(p => {
            if (p.playerId === targetPlayerId) {
              return {
                ...p,
                cards: updatedCards,
                roundScore: calculatePlayerRoundScore(updatedCards)
              };
            }
            return p;
          });
          setRoundPlayers(nextRoundPlayers);

          const nextCardsDrawn = cardsDrawn + 1;
          if (nextCardsDrawn >= 3) {
            setFlipThreeState(null);
            setTimeout(() => {
              resolveDeferredActions(targetPlayerId, deferredActions, newDeck, newDiscard);
            }, 1200);
          } else {
            setFlipThreeState({
              targetPlayerId,
              cardsDrawn: nextCardsDrawn,
              deferredActions
            });
          }
        }
      }
    } 
    // Case 3: MODIFIER or MULTIPLIER CARD DRAWN
    else if (card.type === CARD_TYPES.MODIFIER || card.type === CARD_TYPES.MULTIPLIER) {
      const updatedCards = [...rp.cards, card];
      const nextRoundPlayers = roundPlayers.map(p => {
        if (p.playerId === targetPlayerId) {
          return {
            ...p,
            cards: updatedCards,
            roundScore: calculatePlayerRoundScore(updatedCards)
          };
        }
        return p;
      });
      setRoundPlayers(nextRoundPlayers);

      const nextCardsDrawn = cardsDrawn + 1;
      if (nextCardsDrawn >= 3) {
        setFlipThreeState(null);
        setTimeout(() => {
          resolveDeferredActions(targetPlayerId, deferredActions, newDeck, newDiscard);
        }, 1200);
      } else {
        setFlipThreeState({
          targetPlayerId,
          cardsDrawn: nextCardsDrawn,
          deferredActions
        });
      }
    }
  }, [flipThreeState, players, roundPlayers, currentPlayerIdx, advanceTurn, addLog]);

  // Flip Three Timer loop
  useEffect(() => {
    if (!flipThreeState || gameState !== 'playing') return;

    const timer = setTimeout(() => {
      processFlipThreeDraw(deck, discardPile);
    }, 1500);

    return () => clearTimeout(timer);
  }, [flipThreeState, deck, discardPile, gameState, processFlipThreeDraw]);

  // Resolve deferred action cards sequentially
  const resolveDeferredActions = (playerIndexOrId: string, actionsQueue: Card[], currentDeck: Card[], currentDiscard: Card[]) => {
    if (actionsQueue.length === 0) {
      advanceTurn(roundPlayers, currentPlayerIdx, currentDeck, currentDiscard);
      return;
    }

    const nextActionCard = actionsQueue[0];
    const restQueue = actionsQueue.slice(1);
    
    addLog(`Resolving set-aside Action Card: ${nextActionCard.name} for player who flipped it.`, 'action');

    setActionCardInPlay({
      card: nextActionCard,
      sourcePlayerId: playerIndexOrId,
      step: 'select_target',
      deferredQueue: restQueue
    });
  };

  // Execute Action Card resolution (handles deferred queues)
  const resolveActionCard = (targetPlayerId: string) => {
    if (!actionCardInPlay) return;

    playSound('click');
    const { card, sourcePlayerId, deferredQueue = [] } = actionCardInPlay;
    const sourcePlayer = players.find(p => p.id === sourcePlayerId);
    const targetPlayer = players.find(p => p.id === targetPlayerId);

    if (!sourcePlayer || !targetPlayer) return;

    setActionCardInPlay(null);

    const handleNextQueueOrAdvance = (updatedRoundPlayers: RoundPlayer[], updatedDiscard: Card[]) => {
      if (deferredQueue.length > 0) {
        setTimeout(() => {
          resolveDeferredActions(sourcePlayerId, deferredQueue, deck, updatedDiscard);
        }, 1200);
      } else {
        setTimeout(() => {
          advanceTurn(updatedRoundPlayers, currentPlayerIdx, deck, updatedDiscard);
        }, 1000);
      }
    };

    // 1. FREEZE ACTION
    if (card.value === 'freeze') {
      addLog(`${sourcePlayer.name} froze ${targetPlayer.name}!`, 'action');
      
      const updatedDiscard = [...discardPile, card];
      setDiscardPile(updatedDiscard);

      const nextRoundPlayers = roundPlayers.map(p => {
        if (p.playerId === targetPlayer.id) {
          return { ...p, status: 'frozen' as const };
        }
        return p;
      });
      setRoundPlayers(nextRoundPlayers);
      handleNextQueueOrAdvance(nextRoundPlayers, updatedDiscard);
    } 
    // 2. SECOND CHANCE ACTION
    else if (card.value === 'second_chance') {
      addLog(`${sourcePlayer.name} gave Second Chance to ${targetPlayer.name}.`, 'shield');
      
      const nextRoundPlayers = roundPlayers.map(p => {
        if (p.playerId === targetPlayer.id) {
          return {
            ...p,
            cards: [...p.cards, card]
          };
        }
        return p;
      });
      setRoundPlayers(nextRoundPlayers);
      handleNextQueueOrAdvance(nextRoundPlayers, discardPile);
    } 
    // 3. FLIP THREE ACTION
    else if (card.value === 'flip_three') {
      addLog(`${sourcePlayer.name} forced ${targetPlayer.name} to FLIP THREE!`, 'action');
      
      const updatedDiscard = [...discardPile, card];
      setDiscardPile(updatedDiscard);
      
      setFlipThreeState({
        targetPlayerId: targetPlayer.id,
        cardsDrawn: 0,
        deferredActions: []
      });
    }
  };

  // AI Resolution logic for Action Card
  const aiResolveAction = useCallback(() => {
    if (!actionCardInPlay) return;

    const { card, sourcePlayerId } = actionCardInPlay;
    const sourcePlayer = players.find(p => p.id === sourcePlayerId);
    if (!sourcePlayer) return;

    const activeTargets = roundPlayers.filter(p => p.status === 'active');
    
    if (activeTargets.length === 0) return;

    let targetId = sourcePlayerId;

    if (card.value === 'freeze') {
      const opponents = activeTargets.filter(p => p.playerId !== sourcePlayerId);
      if (opponents.length > 0) {
        opponents.sort((a, b) => b.roundScore - a.roundScore);
        targetId = opponents[0].playerId;
      } else {
        targetId = sourcePlayerId;
      }
    } 
    else if (card.value === 'second_chance') {
      const isSelfActive = activeTargets.some(p => p.playerId === sourcePlayerId);
      const selfHasSecondChance = roundPlayers.find(p => p.playerId === sourcePlayerId)?.cards.some(c => c.type === CARD_TYPES.ACTION && c.value === 'second_chance');
      
      if (isSelfActive && !selfHasSecondChance) {
        targetId = sourcePlayerId;
      } else {
        const opponents = activeTargets.filter(p => p.playerId !== sourcePlayerId);
        if (opponents.length > 0) {
          opponents.sort((a, b) => a.roundScore - b.roundScore);
          targetId = opponents[0].playerId;
        } else {
          targetId = sourcePlayerId;
        }
      }
    } 
    else if (card.value === 'flip_three') {
      const opponents = activeTargets.filter(p => p.playerId !== sourcePlayerId);
      if (opponents.length > 0) {
        opponents.sort((a, b) => b.roundScore - a.roundScore);
        targetId = opponents[0].playerId;
      } else {
        targetId = sourcePlayerId;
      }
    }

    resolveActionCard(targetId);
  }, [actionCardInPlay, players, roundPlayers]);

  // AI Turn Decisions (Hit vs. Stay)
  const aiPlayTurn = useCallback(() => {
    if (gameState !== 'playing' || actionCardInPlay || flipThreeState) return;

    const aiPlayer = players[currentPlayerIdx];
    const rp = roundPlayers.find(p => p.playerId === aiPlayer.id);

    if (!rp || rp.status !== 'active') return;

    if (rp.cards.length === 0) {
      hit();
      return;
    }

    const activeCardsInRow = rp.cards.filter(c => c.type === CARD_TYPES.NUMBER).map(c => c.value);
    
    let bustCardsCount = 0;
    deck.forEach(c => {
      if (c.type === CARD_TYPES.NUMBER && activeCardsInRow.includes(c.value)) {
        bustCardsCount++;
      }
    });

    const bustProbability = deck.length > 0 ? bustCardsCount / deck.length : 0.5;
    const hasSecondChance = rp.cards.some(c => c.type === CARD_TYPES.ACTION && c.value === 'second_chance');
    const uniqueCount = getUniqueNumbersCount(rp.cards);
    
    let shouldHit = false;

    if (uniqueCount >= 6) {
      shouldHit = bustProbability < 0.45 || hasSecondChance;
    } else if (hasSecondChance) {
      shouldHit = bustProbability < 0.6;
    } else {
      shouldHit = bustProbability < 0.22;
    }

    if (Math.random() < 0.1) {
      shouldHit = !shouldHit;
    }

    if (shouldHit) {
      hit();
    } else {
      stay();
    }
  }, [currentPlayerIdx, players, roundPlayers, deck, gameState, actionCardInPlay, flipThreeState, hit, stay]);

  // AI trigger hook
  useEffect(() => {
    if (gameState !== 'playing') return;

    if (actionCardInPlay) {
      const activePlayer = players.find(p => p.id === actionCardInPlay.sourcePlayerId);
      if (activePlayer && activePlayer.isAI) {
        const timer = setTimeout(() => {
          aiResolveAction();
        }, 1500);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (flipThreeState) return;

    const currentPlayer = players[currentPlayerIdx];
    if (currentPlayer && currentPlayer.isAI) {
      const rp = roundPlayers.find(p => p.playerId === currentPlayer.id);
      if (rp && rp.status === 'active') {
        const timer = setTimeout(() => {
          aiPlayTurn();
        }, 1500);
        return () => clearTimeout(timer);
      }
    }
  }, [currentPlayerIdx, gameState, actionCardInPlay, flipThreeState, players, roundPlayers, aiPlayTurn, aiResolveAction]);

  return {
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
    getUniqueNumbersCount,
    calculatePlayerRoundScore
  };
};
