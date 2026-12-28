import { useCallback, useReducer, useRef } from "react";
import { feedbackQueue } from "../utils/feedback";
export default function useFeedbackQueue() {
  const [queue, dispatch] = useReducer(feedbackQueue, []);
  const next = useRef(0);
  const push = useCallback(
    (item) => dispatch({ type: "push", item: { ...item, id: ++next.current } }),
    [],
  );
  const dismiss = useCallback((id) => dispatch({ type: "dismiss", id }), []);
  return { current: queue[0], push, dismiss };
}
