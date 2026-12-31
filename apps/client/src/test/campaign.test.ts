import {it, expect} from 'vitest'
import {loadLocalEngine} from '../engine/localEngine'
import {deal,levels, scores, mysteries, type Case} from '../campaign/case'
import {PORTRAITS} from '../state/profile'

it('replays all nine sizes with real deals and private interviews',async()=>{
  const engine=await loadLocalEngine()
  for(const level of levels.keys()) {
    const file:Case={level,seed:329+level,fa:level%2===0,moves:[]}
    const run=()=>deal(engine,file,PORTRAITS,{})
    const game=run()
    expect(game.view().isJoker).toBe(false)
    expect(game.view().players.length).toBe(levels[level])
    game.play({kind:'questions',lines:['Which bus?','Where are you?','When was this?']})
    expect(game.view().assignedQuestionsToAnswer.length).toBe(3)
    game.play({kind:'answers',lines:['First','Second','Third']})
    const v=game.view()
    expect(v.phase).toBe('INVESTIGATION')
    const others=v.players.filter(p=>p.id!==game.me)
    expect(game.copy(others[0]!.id)).toBeUndefined()
    const claims=others.flatMap(p=>game.interview(p.id).map((text,kind)=>({peer:p.id,kind,text})))
    for(const i of mysteries.keys()){
      if(game.ended()) break
      const peer=scores(game.view(),claims,i)[0]!.id
      game.play({kind:'guess',index:i,peer})
      expect(game.view().solvedChallenges).toContain(mysteries[i])
    }
    const again=run()
    expect(again.view().solvedChallenges).toEqual(game.view().solvedChallenges)
    expect(again.view().winnerPlayerId).toBe(game.view().winnerPlayerId)
  }
},30000)

it('replays trades, forbids forwarding or repeat trades, and supports accusations',async()=>{
  const engine=await loadLocalEngine()
  let accepted=0, declined=0
  for(let seed=1;seed<=10;seed++){
    const file:Case={level:0,seed,fa:false,moves:[]}
    const run=()=>deal(engine,file,PORTRAITS,{})
    const g=run()
    g.play({kind:'questions',lines:['Where did you go?','When was this?','Who was there?']})
    g.play({kind:'answers',lines:['East','Yesterday','Nobody']})
    const peer=g.view().players.find(p=>p.id!==g.me)!.id
    const swap={kind:'swap' as const,peer,index:0}
    const original=g.view().receivedPackages
    g.play(swap)
    expect(g.view().receivedPackages).toEqual(original)
    expect(run().copy(peer)).toEqual(g.copy(peer))
    if(g.copy(peer)) accepted++
    else declined++
    expect(()=>g.play(swap)).toThrow()
    g.play({kind:'joker',peer,index:0})
  }
  expect(accepted).toBeGreaterThan(0)
  expect(declined).toBeGreaterThan(0)
},30000)
