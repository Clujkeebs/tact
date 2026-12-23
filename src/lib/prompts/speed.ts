/** Software that can take too long. "Sales are slow" and "a slow intro" are about something else. */
const TIMED = "(?:pages?|sites?|website|homepage|landing page|web ?app|app|api|endpoints?|checkout|dashboard|server|backend|database|db|quer(?:y|ies)|builds?|deploys?|ci|pipeline|tests?|test suite|scripts?|cli|search|login|admin|function|import|export)";
const TOO_SLOW = new RegExp(`\\b${TIMED}(?: \\w+)? (?:is|are|feels?|seems?|runs?|loads?|gets?|has become|became|got)(?: (?:so|too|very|really|super|pretty|quite|way too|kind of|a bit|getting))* (?:slow(?:ly|er)?|laggy|sluggish)\\b|\\b${TIMED} takes? (?:forever|ages|too long|so long)\\b|\\bslow (?:page )?load(?:ing|s)?\\b`);
const SPEED_UP = new RegExp(`\\bspeed(?:ing)? up (?:(?:the|my|our|this|that|your)? ?(?:\\w+ ){0,2})${TIMED}\\b|\\bmake (?:(?:the|my|our|this|that|your) (?:\\w+ ){0,2})${TIMED} (?:\\w+ )?(?:faster|quicker)\\b`);
/** "The page is slow, speed it up": time is the number to move, so it is measured before and after and never a new page. */
export const wantsSpeed = (request: string): boolean => {
  const text = request.toLowerCase();
  return text.trim().split(/\s+/).length <= 25 && (TOO_SLOW.test(text) || SPEED_UP.test(text)) && !/\b(?:animations?|transitions?|videos?|clips?|scroll\w*|redesign|add|build me|create|write|post|tweet|copy|headline)\b/.test(text);
};
