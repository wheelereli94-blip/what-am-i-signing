// A real Gemini result (gemini-3.1-flash-lite, Dec 14, 2026) for a made-up lease, saved so people
// can see what a check looks like before they add a key. Shown with a "sample" label.
export const SAMPLE_DOC_TEXT = "RESIDENTIAL LEASE (SAMPLE). Landlord: Sample Property Co. Tenant: Sample Tenant. Premises: Apartment 2B.\n1. Term: 12 months starting March 1. This lease renews automatically for another 12 months unless Tenant gives written notice at least 90 days before the end date.\n2. Rent: $1,450 per month, due on the 1st. A late fee of $75 applies after the 3rd, plus $15 per day until paid.\n3. Security deposit: $2,900. Landlord may keep $300 of the deposit as a non-refundable cleaning fee.\n4. Repairs: Tenant pays for all repairs under $250, including appliances supplied by Landlord.\n5. Entry: Landlord may enter the premises at any time without notice.\n6. Early termination: Tenant owes all remaining rent for the full term if Tenant moves out early.\n7. Pets: No pets. Violation: $500 fee.\n8. Utilities: Tenant pays electricity and internet. Landlord pays water and trash.";
export const SAMPLE_RAW = {
 "fairness": {
  "grade": "F",
  "reason": "The lease contains extremely one-sided terms, such as allowing the landlord to enter your home at any time without notice and requiring you to pay for all repairs under $250."
 },
 "summary": "This is a 12-month residential lease agreement for Apartment 2B. It outlines your monthly rent, security deposit, utility responsibilities, and strict rules regarding repairs, pet ownership, and early move-out penalties.",
 "key_terms": [
  {
   "category": "length",
   "term": "Lease term",
   "detail": "The lease lasts for 12 months starting March 1.",
   "quote": "12 months starting March 1"
  },
  {
   "category": "money",
   "term": "Monthly rent",
   "detail": "Rent is $1,450 per month, due on the 1st.",
   "quote": "$1,450 per month, due on the 1st"
  },
  {
   "category": "deposits",
   "term": "Security deposit",
   "detail": "The security deposit is $2,900, with $300 kept as a non-refundable cleaning fee.",
   "quote": "$2,900. Landlord may keep $300 of the deposit as a non-refundable cleaning fee."
  },
  {
   "category": "renewal",
   "term": "Automatic renewal",
   "detail": "The lease renews automatically for another 12 months unless you give 90 days' written notice.",
   "quote": "This lease renews automatically for another 12 months unless Tenant gives written notice at least 90 days before the end date."
  },
  {
   "category": "fees",
   "term": "Late fees",
   "detail": "A $75 fee applies after the 3rd, plus $15 per day until paid.",
   "quote": "A late fee of $75 applies after the 3rd, plus $15 per day until paid."
  }
 ],
 "red_flags": [
  {
   "severity": "high",
   "title": "Landlord entry",
   "quote": "Landlord may enter the premises at any time without notice.",
   "why": "This takes away your right to privacy and peace in your own home.",
   "ask_instead": "Please change this to require at least 24 hours' notice before the landlord enters, except in a true emergency."
  },
  {
   "severity": "high",
   "title": "Tenant pays for repairs",
   "quote": "Tenant pays for all repairs under $250, including appliances supplied by Landlord.",
   "why": "You should not be responsible for paying to fix appliances that the landlord owns and provides.",
   "ask_instead": "Please remove this clause so that the landlord is responsible for all repairs and maintenance of the property and appliances."
  },
  {
   "severity": "high",
   "title": "Early termination penalty",
   "quote": "Tenant owes all remaining rent for the full term if Tenant moves out early.",
   "why": "This could force you to pay thousands of dollars even if you have a valid reason to move out early.",
   "ask_instead": "Please include a clause that allows for early termination with a reasonable fee or if a replacement tenant is found."
  },
  {
   "severity": "medium",
   "title": "Long notice for non-renewal",
   "quote": "at least 90 days before the end date",
   "why": "90 days is a very long time to decide if you want to move, which makes it hard to plan your future.",
   "ask_instead": "Could we change the notice period to 30 or 60 days?"
  }
 ],
 "questions": [
  "Can we remove the requirement for me to pay for repairs under $250?",
  "Will you agree to provide at least 24 hours' notice before entering the apartment?",
  "Is there any way to shorten the 90-day notice period for non-renewal?",
  "What specific cleaning services are covered by the $300 non-refundable fee?"
 ],
 "missing_or_unclear": [
  "The document does not specify the year for the start date.",
  "There is no mention of what happens if the landlord fails to make necessary repairs."
 ],
 "looks_normal": [
  "The rent amount and due date are clearly stated.",
  "The division of utility payments is standard.",
  "The pet policy is clearly stated, even if strict."
 ]
};
