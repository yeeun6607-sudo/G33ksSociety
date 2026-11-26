// Coalesce the same action arriving through two input routes, without dropping
// consecutive hits from one sensor or a deliberate HIT/IDLE pair.
export class HorseInputRouter {
  constructor(onAction){this.onAction=onAction;this.last=null;this.suppressed=0;}
  receive(action,source='simulation',now=performance.now()){
    if(!['HIT','IDLE'].includes(action))return false;
    const last=this.last;
    if(last&&last.action===action&&last.source!==source&&now-last.at>=0&&now-last.at<120){this.suppressed++;return false;}
    const accepted=this.onAction(action);
    if(accepted!==false)this.last={action,source,at:now};
    return accepted!==false;
  }
}
