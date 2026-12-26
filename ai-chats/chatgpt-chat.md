
company_number
name
old_name
state
incorporated
status
paid_up_capital_inr
1	
U63241UP2023PTC100000
Chandika Textiles Private Limited
Uttar Pradesh
2023-07-22
Strike Off
14200000
2	
U26441RJ1988PLC100137
Bluepeak Infra India Limited
Rajasthan
1988-03-18
Active
1500000
3	
U63583TN2003PTC100274
Kaveriya Trading India Private Limited
Tamil Nadu
2003-11-25
Strike Off
10200000
4	
U91543WB1991PTC100411
Quillon Agro India Private Limited
Everline Foods Pvt Ltd
West Bengal
1991-10-04
Active
47400000
5	
U77625KA1992PTC100548
Parvatiya Trading Private Limited
Karnataka
1992-08-08
Active
46700000
6	
U16488TG1997PTC100685
Manthan Logistics Private Limited
Harbourly Electricals Private Limited
Telangana
1997-10-23
Active
42900000
7	
U17981RJ2009PTC100822
Sahyadriya Healthcare Private Limited
Rajasthan
2009-04-28
Amalgamated
34000000
8	
U20696TG2013PTC100959
Sahyadriya Logistics India Private Limited
Telangana
2013-04-03
Strike Off
41500000
9	
U15116WB1993PTC101096
Bluepeak Trading Private Limited
West Bengal
1993-10-15
Amalgamated
8300000
10	
U61825MH1991PTC101233
Bluepeak Chemicals Private Limited
Maharashtra
1991-09-28
Active
38800000
11	
U34950MH2019PTC101370
Kaveriya Trading Private Limited
Maharashtra
2019-05-11
Strike Off
8500000
12	
U33447KL1989PTC101507
Bluepeak Software India Private Limited
Kerala
1989-04-20
Active
44600000
13	
U43191KA2020PTC101644
Zephyrus Logistics Private Limited
Karnataka
2020-02-09
Strike Off
14600000
14	
U39395MH1999PTC101781
Chandika Textiles India Private Limited
Maharashtra
1999-12-16
Active
10700000
15	
U87474KA2021PLC101918
Manthan Steels India Limited
Karnataka
2021-12-24
Under Liquidation
33700000
16	
U80156RJ2000PTC102055
Yashodeep Agro Private Limited
Rajasthan
2000-10-02
Active
4900000
17	
U55876TG1990PTC102192
Kaveriya Chemicals Private Limited
Telangana
1990-05-19
Amalgamated
12500000
18	
U95885KL2008PTC102329
Yashodeep Chemicals Private Limited
Kerala
2008-12-21
Amalgamated
42300000
i am doing a take home assignment for filesure Where I need to build fast client-side company search webpage over the attached companies.csv which is of 600 companies for CAs, lawyers and business owners. So the core requirement is I mentioned. 

The first is search by the current name, old name or the company's number, including the spelling mistakes. The second is make it easy to tell two similar duplicate companies apart. And third is the filter by the state and status. And the fourth is clear, empathy, no match error and having very long input states. Before writing any code, inspect the CSV carefully and give me the exact data types, patterns in this file. Duplicate same status, states, twins, and old names matchings and other companies, current names, private limited versus private limited. India in bracket CIN structure, a concrete search plus ranking specification. How should queries be normalized? How should fuzzy matching work without fulling garbage results? And what exact priority order should matches follow? Twelve tricky test queries: typos, partial CINs, lowercase CINs with spaces, observations, old names, twins, no match, 300 character garbage. With what is the ideal top result should be? 

Wait for my review before jumping into the code
I inspected all 600 companies in the CSV. The biggest challenge in this assignment is distinguishing legally different companies that look identical in search results.

I've prepared a complete review document with the data audit, ranking specification, all eight twin pairs, filter counts and 12 acceptance tests.

No application code has been written.

1. Exact CSV analysis
Column	Data type	Actual observations
company_number	String	600 unique CINs, each 21 characters
name	String	424 distinct names, 20–45 characters
old_name	Nullable string	90 populated, 510 empty, 86 distinct
state	Enum	10 states
incorporated	Date	1985-01-05 to 2024-12-17
status	Enum	4 statuses
paid_up_capital_inr	Integer	₹2,00,000 to ₹4,99,00,000
There are no duplicate CINs, malformed dates or completely duplicated rows.

Status distribution
Status	Companies
Active	339
Amalgamated	91
Strike Off	85
Under Liquidation	85
State distribution
State	Companies	State	Companies
Delhi	70	Maharashtra	60
Uttar Pradesh	70	West Bengal	57
Gujarat	67	Kerala	52
Rajasthan	65	Tamil Nadu	52
Karnataka	62	Telangana	45
2. The hidden challenges in this dataset
A. Duplicate companies
Matching fields	Duplicate groups	Companies involved
Same current name	132	308
Same name + state	28	57
Same name + status	64	139
Same name + state + status	8	16
Same name + full incorporation date	0	0
51.3% of the companies share their current name with another company.

Four names appear five times each.

Devgiri Chemicals Private Limited
Kaveriya Trading Private Limited
Manthan Logistics Private Limited
Vasundhra Chemicals Private Limited
B. Identical twins
Consider these two actual records.

Field	Company A	Company B
Name	Manthan Logistics Private Limited	Manthan Logistics Private Limited
State	Telangana	Telangana
Status	Active	Active
Incorporated	23 Oct 1997	5 Dec 2000
Paid-up capital	₹4,29,00,000	₹3,28,00,000
CIN ending	100685	157129
Even after applying both filters, the user still has two companies to choose from.

My recommendation: Every result should display the full CIN, incorporation date, state, status and paid-up capital. Highlight the distinguishing information when names repeat.

C. Former names matching current companies
This is particularly important for FileSure.

Observation	Count
Companies having former names	90
Distinct former names matching another current name exactly	29
Distinct matches after abbreviation normalization	49
Former-to-current company pairs after normalization	77
For example, searching Bluepeak Chemicals Pvt Ltd should produce the following order.

Rank	Current company	Reason
1	Bluepeak Chemicals Private Limited	Current name match
2	Nilgirica Steels India Private Limited	Formerly Bluepeak Chemicals Pvt Ltd
The second result needs a visible “Formerly Bluepeak Chemicals Pvt Ltd” label so users understand why it appeared.

D. Private Limited, Pvt Ltd and India
Naming pattern	Records
Private Limited	506
Standalone Limited	94
India without brackets	191
(India) with brackets	20
Former names containing Pvt Ltd	35
Seven company names appear with both India and (India) spellings.

Another 46 names exist with both private and public legal endings after normalizing brackets.

Therefore, permanently removing words like India, Private and Limited would lose important distinctions.

E. CIN structure
Actual example from your CSV is U63241UP2023PTC100000.

Segment	Meaning
U	Unlisted
63241	Industry code
UP	State code
2023	Incorporation year
PTC	Private limited company
100000	Registration number
The segment meanings follow the government's Annual Survey of Industries manual. 

All 600 CINs agree with their corresponding state and incorporation year. All six-digit registration endings are unique in this particular dataset.

3. Proposed search specification
Query normalization
User input	Normalized interpretation
BLUEPEAK	bluepeak
Bluepeak Chemicals	bluepeak chemicals
Pvt. Ltd.	private limited
Pvt Limited	private limited
Private Ltd	private limited
(India)	india, with original punctuation remembered
u63241 up 2023 ptc 100000	U63241UP2023PTC100000
Additional rules:

Preserve original CSV values for display.
Normalize uppercase, punctuation and repeated whitespace.
Search current and former names independently.
Preserve explicit legal-form preferences.
Require India when explicitly entered.
Use the complete CIN as the unique identity.
Exact ranking priority
I recommend deterministic ranking so every result can be explained.

Priority	Match type
1	Exact full CIN
2	CIN prefix
3	CIN suffix
4	CIN substring
5	Exact normalized current name
6	Exact normalized former name
7	Exact current name without omitted qualifiers
8	Exact former name without omitted qualifiers
9	Complete word matches
10	Word-prefix matches
11	Controlled fuzzy matches
Within equally relevant results, prefer matching punctuation, fewer additional words and matching word order. Use alphabetical name, state, incorporation date and CIN for deterministic ordering afterward.

I would avoid automatically promoting Active companies. A lawyer may specifically be investigating a struck-off company.

4. Fuzzy matching without garbage results
I recommend Damerau–Levenshtein distance, which handles missing letters, additional letters, replacements and adjacent letter swaps.

Word length	Maximum spelling errors
1–3 characters	0
4–7 characters	1
8+ characters	2
Additional safeguards:

Maximum two edits across the complete query.
Maximum 25% spelling difference across distinctive words.
Every meaningful query word must match.
Generic words cannot independently qualify unrelated companies.
Run fuzzy matching only when direct matching finds nothing.
Never automatically correct a CIN. Show a separate suggestion for a uniquely identifiable one-character mistake.
For example, Qzxvorn Chemicals Pvt Ltd should return zero results, even though the CSV contains 65 current companies with Chemicals in their names.

5. Twelve tricky test queries
These expected results are based on actual CSV records and the proposed ranking rules.

#	Search query	Ideal top result
1	u63241 up 2023 ptc 100000	Chandika Textiles Private Limited, Uttar Pradesh, Strike Off
2	U53131KA	Falconry Healthcare India Private Limited, incorporated 2023
3	157129	Manthan Logistics Private Limited, Telangana, incorporated 2000
4	U63241UP2023PTC100001	Zero exact matches. Suggest CIN ending 100000 separately
5	Zephryus Logsitics	Zephyrus Logistics Private Limited
6	Everlne Foods Private Limited	Quillon Agro India Private Limited, formerly Everline Foods Pvt Ltd
7	Bluepeak Chemicals Pvt. Ltd.	Bluepeak Chemicals Private Limited first, Nilgirica Steels India Private Limited second
8	Aarohan Infra (India) Pvt Ltd	Aarohan Infra (India) Private Limited first, unbracketed version second
9	Manthan Logistics Ltd	Manthan Logistics Limited, Kerala, Amalgamated
10	Manthan Logistics + Telangana + Active	Both identical twins, CIN endings 100685 and 157129
11	Qzxvorn Chemicals Pvt Ltd	No matching companies
12	x repeated 300 times	Input-length warning, no search performed
6. Empty, error and edge states
Situation	Recommended message
Empty search	Search by company name, former name or CIN.
No matches	We couldn’t find a matching company. Try a shorter name or the last six digits of its CIN.
Filters hide results	2 companies match your search, but neither matches these filters. Clear filters.
Very long input	Your search has 300 characters. Please shorten it to 128 or fewer.
CSV loading failure	We couldn’t load the company list. Please try again.
Generic query such as Pvt Ltd	Enter a company name or CIN to narrow your search.
7. Performance recommendation
For just 600 companies, everything can be handled client-side.

Parse the CSV once.
Precompute normalized search values.
Maintain a CIN lookup.
Apply state and status filters together.
Run expensive spelling comparisons only when necessary.
Target under 100 ms from typing to displayed results.
The performance target and fuzzy thresholds are proposed design decisions. They will need testing after implementation.

My strongest recommendation for this assignment is to focus on helping users confidently identify the correct legal entity. The duplicate handling, former-name explanations and CIN accuracy will demonstrate a deeper understanding of the problem FileSure is solving.

I'll wait for your review before starting any code or UI implementation.


FileSure-search-review.md

Pasted text.txt
Document
The above output you gave, I checked it. Your specs against the CSV and started building the app. Two edge cases I want to double-check before locking the rule is for CI and typo suggestions, you suggested never auto-correcting and only showing a separate suggestions for uniquely identifiable one-character mistakes. Should that suggestion also trigger if someone mistypes a six-digit registration ending like 157128 instead of 157129, or only for the full near-full 21-character CINs? Because short six-digit typos could falsely suggest random companies. And the second question is, for the 128-character limit, what if the CIN copies a line from an email like Monthan Logistics Private Limited U16488TG1997PTC100685 name plus CIN together? Right now our spec treats that as either a CIN query or a name query. How should you mix name plus CIN input behave? And also I pasted a search.js. I implemented your specs in this search.js file. All 12 test cases pass plus a few edge cases I already caught and fixed one bug where adderate, adderate, adderate was being classified as generic instead of invalid because normalized CIN didn't strip adderate. Now act as a strict QA engineer trying to break my code. Look for subtle bug in ranking priority, normalization, or Damerau-Levenshtein matching. Edge cases with Monthan Logistics Private Limited U16488TG1997PTC100685 name plus CIN pasted together, short one-two character queries U P comma A mistyped word with India, and filter plus fuzzy search combinations. Any dead code or unnecessary complexity I should clean up before my 30-minute live interview
I ran your actual search.js against all 600 companies using Node.js. I also tested additional adversarial queries and constructed a small synthetic dataset to isolate ranking bugs.

My verdict: The architecture is good, but I wouldn't lock the search engine yet. Several queries return the correct first result while silently including incorrect companies underneath. Your existing tests can pass without catching these problems.

1. Locking the two undecided rules
A. Should six-digit CIN endings receive typo suggestions?
No. Keep partial CIN matching strictly literal.

Your example 157128 actually demonstrates why. I checked the CSV and found two companies exactly one digit away.

Entered	Actual ending	Company
157128	157129	Manthan Logistics Private Limited
157128	147128	Kaveriya Chemicals India Private Limited
I generated every possible single-digit substitution of the 600 registration endings. 3,010 distinct nonexistent six-digit inputs were one substitution away from multiple companies.

That's enough evidence to justify a conservative policy.

Input	Recommended behaviour
157129	Exact suffix match
157128	No results, no suggestion
U16488TG	Literal CIN prefix
20-character CIN	Literal partial matching only
21-character CIN with one mistake	Separate suggestion if exactly one candidate qualifies
22-character CIN	Invalid-length guidance
Multiple possible corrections	No suggestion
Bug in your implementation — lines 728–737
if (rawMatches.length === 0 &&
    (isFullCINShape(cinCompact) || cinCompact.length >= 16))
And:

if (close.length > 0 && close.length <= 3)
Your implementation currently permits suggestions for 20–22-character inputs and allows three possible candidates.

Change the policy to:

cinCompact.length === 21
And:

close.length === 1
Keep uniqueness global across the dataset, independently of filters.

B. Mixed company name + CIN pasted together
Example:

Monthan Logistics Private Limited U16488TG1997PTC100685
Your current output: Zero results.

Expected output: Manthan Logistics Private Limited, Telangana, incorporated 23 October 1997.

The name contains a mistake, but the CIN identifies the company exactly.

I recommend introducing an identifier extraction step before query classification.

Input scenario	Expected behaviour
Correct name + correct CIN	Return exact CIN
Mistyped name + correct CIN	Return exact CIN and indicate the spelling difference
Completely different name + correct CIN	Return exact CIN with a prominent name-mismatch warning
Correct name + incorrect full CIN	Show identifier failure and offer a separate name search
Two different full CINs	Ask the user to search one CIN at a time
Name + partial CIN	Require both components to match the same company
More than 128 characters	Preserve input and show length guidance
For conflicting names, display something like:

The CIN matches Manthan Logistics Private Limited.
The company name you entered differs from the registered name. Please verify before continuing.

This is especially useful for CAs and lawyers copying information from emails and documents.

Keep the 128-character limit. Apply it after trimming surrounding whitespace. Your longest stored company name is 45 characters, so ordinary name-plus-CIN pastes comfortably fit.

2. Strict QA report — confirmed bugs
I've ordered these by interview and product risk.

🔴 Bug 1 — Legal-form filtering is broken
Lines 357–449 and 499–505

Search:

Manthan Logistics Ltd
Expected	Actual
1 public company	7 companies
Zero private companies	6 private companies
It gets worse when filters are applied.

Query	Filter	Actual output
Manthan Logistics Ltd	Active	4 private companies
Manthan Logistics Ltd	Telangana	2 private companies
Monthan Logistics Ltd	Active	4 private companies
The genuine public company is in Kerala and has Amalgamated status.

The correct response under the Active filter should be filtered-out.

I checked all 94 public-company records. 57 of their full-name searches returned at least one private company.

Root cause
You enforce legal form during exact core matching, but subsequent word and prefix matching can bypass it.

Your fuzzy matcher also explicitly ignores missing legal tokens.

Fix
Apply this condition at the beginning of both direct and fuzzy scoring functions:

if (
  qNorm.legalForm !== 'none' &&
  qNorm.legalForm !== tNorm.legalForm
) return null
Under your existing specification, explicit legal form is a hard constraint.

Priority: Fix immediately.

🔴 Bug 2 — Fuzzy matching generates hundreds of garbage results
Lines 472–520

These are actual results from your implementation.

Query	Actual results	Recommended
Indai	211	0
privat	506	0
logsitics	42	0 or an industry suggestion
Xxuepeak	25	0
li ltd	600	0
The last one is particularly embarrassing during a demonstration.

Root cause
Your fuzzy function iterates over:

qNorm.tokens
It also compares against every target token, including private, limited and india.

Consequently, privat is treated as a distinctive word one edit away from private.

Fix
Fuzzy-match distinctive tokens only:

qNorm.distinctiveTokens
tNorm.distinctiveTokens
Additionally, require a fuzzy match to account for the company's brand word.

Handle India and legal qualifiers separately.

For a genuine query such as Monthan Logistics India, fuzzy matching should correct Monthan while enforcing India.

🔴 Bug 3 — Repeated words reuse the same target token
Lines 383–390 and 410–428

Query	Actual results
man man	33
Manthan Logistics Manthan	7
li ltd	600
Your direct matcher uses:

tTokens.indexOf(qt)
This allows two query words to match the same target word.

Your fuzzy matcher already handles this using usedIndices. Your direct matcher doesn't.

Fix
Require one-to-one token matching for all matching tiers.

For prefix matching, reserve exact matches first and then assign remaining prefixes to unused target tokens.

🟠 Bug 4 — Short CIN queries behave inconsistently
Lines 193–200 and 684–725

Query	Actual output	Expected
U	No results, fuzzy executed	Too short
P	No results, fuzzy executed	Too short
A	No results, fuzzy executed	Too short
UP	No results, fuzzy executed	No name match or state guidance
U1	Name search	Too short for CIN
12	6 companies	Too short
U16	5 companies	Too short
PTC1	Name search	Literal CIN fragment
,	Invalid	Correct
@@@	Invalid	Correct
Your previous punctuation fix works for @@@.

Root cause
if (digitCount < 2) return false
You're using the number of digits to determine CIN intent without consistently checking minimum length.

Recommended rules
Single-character name query → too-short.
Name query of two or more letters → direct prefix matching.
CIN-like query shorter than four characters → too-short.
CIN fragment of four or more characters containing a digit → literal matching.
Never run fuzzy matching for one-to-three-character standalone queries.
🟠 Bug 5 — India bracket preference works in only one direction
Lines 327–329 and 522

I tested both queries.

Query	Current first result
Aarohan Infra (India) Pvt Ltd	Aarohan Infra (India) Private Limited
Aarohan Infra India Pvt Ltd	Aarohan Infra (India) Private Limited
The second query should prioritize the unbracketed company in Rajasthan.

Your implementation only penalizes missing brackets when the user explicitly supplies brackets.

Fix
const bracketMismatch =
  qNorm.hasIndia &&
  qNorm.hasBracketIndia !== tNorm.hasBracketIndia
    ? 1
    : 0
Apply the same logic in both scoring functions.

🟠 Bug 6 — Fuzzy ranking contradicts your specification
Lines 38–39 and 538–554

You currently define:

FUZZY_CURRENT: 11,
FUZZY_FORMER: 11.2
And compare priority before edit distance.

This means a two-edit current name beats a one-edit former name.

I confirmed this using a synthetic test fixture.

Candidate	Edit distance	Actual rank	Expected rank
Bluepexx Foods — current	2	1	Excluded
Bluepeax Foods — former	1	2	1
Query was Bluepeak Foods.

Your specification says to retain only candidates at the smallest qualifying edit distance.

Correct fuzzy ranking
Minimum total edit distance.
Current name before former name when distances tie.
India punctuation preference.
Fewer additional words.
Word order.
Alphabetical and deterministic tie-breakers.
Remove worse-distance candidates before applying filters.

🟠 Bug 7 — Incorrect word-length threshold
Line 486

Your implementation uses:

Math.max(qt.length, tt.length)
Our specification uses the shorter word.

Example:

Manthan gro
Your implementation returns three companies by correcting gro to agro.

But gro has three characters and should receive zero fuzzy edits.

The same problem appears with:

Bluepeak Chmical
The shorter word has seven characters but receives a two-edit allowance.

Fix
const maxWordEdits = maxEditsForWord(
  Math.min(qt.length, tt.length)
)
You are also missing the two-edit safeguard requiring the same first two letters or another exact distinctive word.

3. Damerau–Levenshtein implementation review
Your implementation correctly handles adjacent character swaps.

However, technically you're implementing Optimal String Alignment distance (OSA), the restricted version of Damerau–Levenshtein.

I verified this using the standard distinguishing example.

Input A	Input B	Your function	Unrestricted DL
CA	ABC	3	2
ab	ba	1	1
Should you rewrite it?
No. OSA is suitable for the spelling errors you're handling.

Rename the function to optimalStringAlignmentDistance or accurately document it as restricted Damerau–Levenshtein.

During your interview, explain:

I used Optimal String Alignment distance because adjacent character swaps are common typing mistakes. I bounded the edit distance and applied it only after direct matching failed, which keeps the results predictable.

Your current matrix uses 
O
(
m
n
)
O(mn) time and 
O
(
m
n
)
O(mn) space per comparison. With this dataset, correctness deserves higher priority than rewriting the matrix for memory optimization.

4. Filter + fuzzy search combinations
Some of your existing design decisions are correct and worth preserving.

Query	Filters	Actual behaviour	Verdict
Manthan Logistics	Telangana + Active	2 twins	✅
Monthan Logistics India	None	1 correct company	✅
Monthan Logistics India	Active	Filtered-out	✅
Monthan Logistics Indai	None	1 relevant company	Qualifier policy needs clarification
Manthan Logistics Ltd	Active	4 private companies	❌
Monthan Logistics Ltd	Active	4 private companies	❌
Incorrect full CIN ending 100001	Active	Suggests Strike Off company	⚠️
For the final case, your CIN suggestions currently bypass filters. Either suppress the suggestion or explicitly explain that the suggested company is outside the current filters.

Preserve your existing decision to search globally before filtering. Otherwise, a filter can cause the engine to invent a weaker fuzzy alternative when the correct company already exists.

5. Additional normalization issues
Issue	Current behaviour	Fix
Unicode normalization	Full-width CIN becomes invalid	Apply NFKC
Trailing comma after CIN	Falls into name search	Recognize surrounding punctuation
130 spaces	Too long	Trim before length validation
Raw query length	Counts UTF-16 code units	Count Unicode code points if promising a character limit
Invalid numeric mixed input	Can fall into fuzzy name search	Explicit query classification
Qzxvorn Chemicals Pvt Ltd	Suggests Chemicals	Remove generic industry fallback
Your isFuzzy flag is also true for unsuccessful searches like A and Qzxvorn Chemicals Pvt Ltd.

I would use isFuzzy to indicate that displayed results are fuzzy matches. If you need debugging information, keep a separate attemptedFuzzy flag.

6. Dead code and unnecessary complexity
Your pasted file is 878 lines. The length itself is acceptable, but several sections can be simplified.

Location	Problem	Recommendation
193	raw parameter unused	Remove parameter
203–205	isFullCINShape() is redundant in the existing OR condition	Replace with explicit suggestion policy
462–465	closeIndia checks for India after establishing it is absent	Replace with a simple guard
468–470	totalEdits and distinctiveEdits effectively duplicate work	Consolidate after fixing token handling
564–572	Repeated alphabetical comparison logic	Extract shared comparator
596–779	Repeated response object construction	Create a small response helper
684–725	Repeated CIN match objects	Extract CIN scoring function
826–833	Generic industry suggestion creates misleading suggestions	Remove
254–262	Current names normalized twice during indexing	Reuse normalized values
Also, exactCount is calculated during prefix matching but never used to rank candidates by the number of complete words, despite the specification requiring that preference.

7. How I would structure the final search engine
8. Additional regression tests you should add
Keep your original 12 tests and add these.

#	Query	Expected assertion
13	157128	Zero results and zero suggestions
14	Manthan Logistics Ltd	Exactly one result
15	Manthan Logistics Ltd + Active	Filtered-out
16	Monthan Logistics Ltd	No private companies
17	Indai	Zero company results
18	privat	Zero company results
19	li ltd	Zero company results
20	man man	Zero company results
21	U16	Too short
22	12	Too short
23	Aarohan Infra India Pvt Ltd	Unbracketed company first
24	Manthan gro	Zero fuzzy results
25	Xxuepeak	Zero fuzzy results
26	Monthan Logistics India + Active	Filtered-out
27	Name + valid full CIN	Exactly one CIN match
28	Conflicting name + valid full CIN	Exact CIN with warning
29	Full CIN followed by comma	Correct identifier match
30	130 whitespace characters	Empty state
Most important testing improvement: Assert the complete result count, excluded companies, match reason, search mode and suggestion count alongside the first result.

Your original test for Manthan Logistics Ltd is a good example of why first-result assertions alone are insufficient.

9. What I would fix before the 30-minute interview
Priority	Work
P0	Legal-form enforcement across all matching tiers
P0	Generic-word fuzzy matching and token reuse
P0	Mixed name + CIN extraction
P1	Short-query classification and CIN suggestions
P1	Minimum-distance fuzzy ranking
P1	India bracket symmetry and word-length thresholds
P2	Unicode normalization and response-object cleanup
P2	Rename OSA and remove redundant logic
I would keep the deterministic search architecture, client-side index, duplicate metadata, CIN map and global-search-before-filtering approach.

Those are defensible engineering decisions for this assignment.

I haven't modified your source file. This review covers the pasted search engine and its behaviour against the CSV. I haven't tested the browser UI, rendering performance or keyboard interactions.

I fixed all the seven bugs you caught and all 42 regression tests now passes, including R one three two R three six. All 94 public companies checked against private leaks and all 600 CINs, names, old names and NFKCs. Before I lock search.js, I want to push back on one UX decision and ask about two real failure cases I just found. First is hard legal form constraint versus real user behavior. Blue Peak Chemicals Limited and Chenrica Textiles Limited now returns zero result even though private limited versions exist. For Monthan Logistics Limited returning only the public companies is definitely right, but when zero public companies exist, should we keep results empty and show a separate, did you mean private limited hint like we do for CIN typos, or keep it strictly zero? The second is typo inside the qualifiers. Blue Peak Chemicals Private Limited and Monthan Logistics India Private Limited both return zero results right now because limited I N limited LIMTED to INDAI fall into the distinctive tokens instead of matching limited and India. Since we excluded generic words from fuzzy matching, what's the cleanest rule to fix those without breaking INDAI to zero or PRIVAT to zero? The third question is look-alike. Exceptions I kept are narrow six char zero to zero suggestion. The example is only when exactly one company matches while keeping digits. Only six-digit typos like 157128 at zero suggestion. Is that exceptions defensible or would you drop it for the sake consistency? Be very decisive and decision-making. I am making, I am moving to UI review and deployment next. I am again pasting the third point. Maybe you not understand what I really mean to be

3. Lookalike exception: I kept a narrow 6-char O->0 suggestion (e.g. "1OOOOO" -> "100000") only when exactly 1 company matches, while keeping digit-only 6-digit typos like "157128" at 0 suggestions. Is that exception defensible, or would you drop it for strict consistency?
My recommendation is to lock the search behaviour after these three decisions and move to UI review. You have already covered the major correctness risks.

I checked your examples against the actual CSV again. I haven't received the revised search.js, so these are design decisions for the updated implementation.

1. Hard legal-form constraint vs real user behaviour
Decision: Keep the hard constraint and introduce a separate, explicit alternative suggestion.

A CA or lawyer searching for a public company should never receive a private company presented as a matching result. However, an empty screen when a relevant alternative exists is unnecessarily frustrating.

Expected behaviour
Query	Primary results	Alternative suggestion
Bluepeak Chemicals Limited	0	Bluepeak Chemicals Private Limited
Chandika Textiles Limited	0	Chandika Textiles Private Limited
Manthan Logistics Limited	1 public company	None
Manthan Logistics Limited + Active	Filtered-out	Clear filters
Qzxvorn Chemicals Limited	0	None
Recommended UI copy
No companies found with this legal form

We found companies with a similar name registered as Private Limited.

Search for Bluepeak Chemicals Private Limited →

Implementation rules
Show this alternative only when:

The user explicitly supplied a legal form.
Zero matching companies exist globally under that legal form.
The distinctive company words match exactly after normalization.
The alternative preserves any explicitly supplied India qualifier.
The user must deliberately select the alternative.
Never include alternative suggestions in the primary result count.

One additional observation from your examples is that the CSV contains Bluepeak as one word and Chandika, rather than Chenrica. Treat spacing differences separately. Don't loosen the spelling threshold just to accommodate Chenrica.

For Blue Peak Chemicals, you can join adjacent query tokens when their concatenation exactly matches a known company word.

2. Typos inside qualifiers — LIMTED, INDAI, PRIVAT
Decision: Implement context-aware qualifier correction before ordinary fuzzy matching.

Do not put generic words back into your general fuzzy matcher. That would reopen the bug where privat returned 506 companies.

Instead, introduce a small, separate qualifier correction stage.

Rules
Rule	Decision
Maximum qualifier edit distance	1
Minimum mistyped qualifier length	4 characters
Distinctive company name required	Yes
Qualifier-only correction allowed	No
Corrected qualifiers per query	Maximum 1
Count correction towards total edit budget	Yes
Correct ambiguous qualifier candidates	No
Recognize only the canonical qualifiers private, limited and india.

Expected behaviour
Query	Expected result
Bluepeak Chemicals Private Limted	Bluepeak Chemicals Private Limited
Bluepeak Chemicals Privat Limited	Bluepeak Chemicals Private Limited
Monthan Logistics Indai Private Limited	Manthan Logistics India Private Limited
Manthan Logistics Indai	Manthan Logistics India Private Limited
Indai	Zero
Privat	Zero
Limted	Zero
Privat Limted	Zero
Qzxvorn Chemicals Privte Limited	Zero
Indai Pvt Ltd	Zero
The important safeguard is that a corrected qualifier must be supported by an independently matching company name.

Recommended processing order
For Monthan Logistics Indai Private Limited, the total edit cost is:

Monthan → Manthan = 1
Indai → India = 1
Total = 2
This fits your existing two-edit budget.

Keep the original query visible in the input so the user can see what they entered.

3. Six-character O → 0 lookalike exception
Decision: KEEP IT.

Now that you've clarified the exact exception, I support it.

There is a meaningful distinction between these two cases.

Input	Interpretation
1OOOOO	Contains letters in a numeric registration number
157128	A perfectly valid six-digit sequence
With 1OOOOO, you're resolving a visually ambiguous character under a known numeric format. With 157128, you're guessing which valid digit the user intended.

I verified that 100000 uniquely identifies Chandika Textiles Private Limited in your CSV.

Lock the exception with these conditions
Exactly six characters after permitted separator normalization.
Contains at least one actual digit.
Contains at least one letter O.
Contains only digits and uppercase or lowercase O.
Replace O exclusively with zero.
Exactly one six-digit registration ending matches globally.
Display a separate suggestion.
Never automatically select the company.
Expected behaviour
Input	Behaviour
1OOOOO	Suggest 100000
1ooooo	Suggest 100000
100O00	Suggest 100000
100000	Direct result
157128	Zero suggestions
OOOOOO	Invalid
1OOOOB	No suggestion
1IIIII	No suggestion
10000	Literal partial matching
Do not extend the exception to I → 1, S → 5, B → 8, or other lookalikes at this stage. That introduces unnecessary ambiguity.

Interview defence
If the interviewer challenges this exception, say:

I distinguish between formatting ambiguity and identifier correction. The registration ending is numeric, so an O in that position cannot be a valid character. I can safely offer a zero-substitution suggestion when it identifies exactly one company. A six-digit numeric typo is different because every character is already valid, and changing it could point to an unrelated legal entity. In either case, I never silently correct an identifier.

That's a defensible product decision grounded in the dataset.

4. Final search behaviour to freeze
Feature	Final decision
Exact CIN	Highest priority
Partial CIN	Literal matching, minimum four characters
Full CIN typo	Unique one-edit suggestion
Six-digit numeric typo	No correction
Six-character O/0 exception	Keep narrow suggestion
Legal form	Hard constraint
Alternative legal form	Separate opt-in suggestion
Qualifier typo	Context-aware, maximum one edit
Generic-only fuzzy queries	Reject
Name + CIN	Exact CIN wins, flag name conflicts
Maximum query length	128 trimmed characters
Fuzzy edit budget	Maximum two total edits
Filters	Apply after global matching
Duplicate companies	Preserve every CIN
5. Final regression tests before freezing
Add these ten cases to your existing 42.

Test	Query	Expected
R43	Bluepeak Chemicals Limited	Zero primary results, private alternative
R44	Manthan Logistics Limited	One public result, no alternative
R45	Manthan Logistics Limited + Active	Filtered-out, no alternative
R46	Bluepeak Chemicals Private Limted	Correct company
R47	Monthan Logistics Indai Private Limited	Correct Rajasthan company
R48	Indai	Zero
R49	Privat Limted	Zero
R50	1OOOOO	Unique suggestion for 100000
R51	OOOOOO	No suggestion
R52	157128	No suggestion
After these pass, freeze search.js. I would not add phonetic matching, semantic search, additional lookalike mappings or more sophisticated fuzzy algorithms before your interview.

Your next biggest opportunity is the UI, particularly how clearly it communicates why a result matched, how it distinguishes twins, and how easily a professional can verify the correct company before acting.





