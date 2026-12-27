// SmartMount — prefilled Google Form link for site feedback.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SM_FEEDBACK = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FEEDBACK_URL =
    'https://docs.google.com/forms/d/e/1FAIpQLSelVq7RR2cvFw06kFtNe7pUvoGRJqYlQ6C0TjcxQQQxOmAgNg/viewform?usp=pp_url&hl=iw&entry.1082034994=SmartMount';

  function getFeedbackUrl() {
    return FEEDBACK_URL;
  }

  return {
    FEEDBACK_URL,
    getFeedbackUrl,
  };
});
