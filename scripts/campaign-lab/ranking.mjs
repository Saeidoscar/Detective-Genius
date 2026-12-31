import { clues } from './simulation.mjs'

// No identity, position, role, seed, profile, or exact words enter the model.
export const fields = ['bias','match','different','competingMatch','otherClaim','duplicate','smallTable']
export function features(seat,i,id) {
  const prefix = clues[[1,0,0,2][i]]
  const expected = prefix + [seat.asked,seat.answered,seat.question,seat.answer][i]
  const own = seat.claims.filter(c=>c.from===id)
  const rest = seat.claims.filter(c=>c.from!==id)
  return [1,
    +own.some(c=>c.text===expected),
    +own.some(c=>c.text.startsWith(prefix) && c.text!==expected),
    +rest.some(c=>c.text===expected),
    +own.some(c=>!c.text.startsWith(prefix)),
    +own.some(c=>rest.some(d=>d.text===c.text)),
    1/seat.others.length]
}

const dot = (w,x)=>w.reduce((s,v,i)=>s+v*x[i],0)
export const probability = (w,x)=>1/(1+Math.exp(-dot(w,x)))

export function fit(rows) {
  if (!rows.length) throw new Error('No examples')
  const weights = fields.map(()=>0)
  // Deterministic, regularized logistic regression on referee feedback.
  for (let epoch=0;epoch<500;epoch++) {
    const gradient = fields.map(()=>0)
    for (const {x,y} of rows) {
      const residual = y-probability(weights,x)
      for (let i=0;i<fields.length;i++) gradient[i]+=residual*x[i]
    }
    for (let i=0;i<fields.length;i++)
      weights[i]+=2*(gradient[i]/rows.length-(i ? 0.001*weights[i] : 0))
  }
  return weights
}

export function ranker(weights) {
  return (seat,i,eligible,original)=>{
    const score = id=>dot(weights,features(seat,i,id))
    // Rotate from the baseline random pick to avoid always favoring seat zero.
    const start=eligible.indexOf(original)
    let best=original, high=score(original)
    for (let j=1;j<eligible.length;j++) {
      const id=eligible[(start+j)%eligible.length], value=score(id)
      if (value>high) { best=id; high=value }
    }
    return best
  }
}
