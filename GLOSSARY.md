# Glossary

**Document**:
One page of Service-Public.fr, identified by `doc_id`. It is what a result card links to; there are three kinds (Fiche pratique, Question-réponse, Comment faire si...), all competing equally.
_Avoid_: guide, article, page

**Chunk**:
A piece of a Document. It is the unit that is embedded and scored; a Document has many.
_Avoid_: passage, snippet (a snippet is the text shown on a card)

**Result**:
A Document shown for a query, represented by its best Chunk. At most 5 per query, one per Document.

**Score**:
Cosine similarity between the query and a Chunk. A Document's Score is that of its best Chunk.
_Avoid_: relevance, similarity (when meaning the Score)

**No good matches**:
Outcome when the top Document's Score is below 0.5. When it holds, no Results are shown; otherwise all up-to-5 Results are shown, however weak.

**Theme**:
A topic tag on a Document. A Document can have several, or none; one with none matches only an unfiltered search. Always all shown on its card; those matching the active filter are highlighted.

**Audience**:
Who a Document is for: Particuliers, Professionnels, or both. A Document for both matches either audience filter and shows both badges.

**Filter**:
An optional hard restriction on Audience or Theme. A Document matches when its tags overlap the selection.

**Question**:
A French query in the eval set, with the list of Acceptable Documents it should find.

**Acceptable Document**:
Any Document in a Question's expected list.

**Hit**:
A Question whose Results include at least one Acceptable Document in the top 5.

**Off-topic question**:
A Question with no Acceptable Documents. It passes only on No good matches.
