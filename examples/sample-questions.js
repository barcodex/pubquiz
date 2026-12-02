/*
 * Quiz data. Replace the sample questions below with the real ones.
 * The format is plain JSON assigned to window.QUIZ_DATA, so the app works
 * when index.html is opened straight from disk (no web server needed).
 * See README.md for the description of every field.
 */
window.QUIZ_DATA = {
  "title": "Pub Quiz",
  "subtitle": "What? Where? When? — English edition",
  "settings": {
    "discussionSeconds": 60,
    "warningBeforeEndSeconds": 10,
    "answerWritingSeconds": 10
  },
  "rounds": [
    {
      "title": "Round 1",
      "questions": [
        {
          "id": "sample-1-1",
          "text": "SAMPLE QUESTION. In the 19th century, sailors on long voyages were given this fruit, which is why British sailors got a nickname that is still used for all British people in some countries. Name this fruit.",
          "answer": "Lime",
          "accept": ["Limes"],
          "comment": "The nickname is “limey”: lime juice was used to prevent scurvy in the Royal Navy.",
          "source": "https://en.wikipedia.org/wiki/Limey"
        },
        {
          "id": "sample-1-2",
          "text": "SAMPLE QUESTION. Look at the handout. Which number comes next?",
          "image": "images/sample-handout.svg",
          "answer": "3",
          "comment": "The Fibonacci sequence: each number is the sum of the two before it.",
          "author": "Placeholder"
        },
        {
          "id": "sample-1-3",
          "text": "SAMPLE QUESTION. This city has more bridges than Venice and is sometimes called “the Venice of the North”, although several other cities claim the same title. It was founded by a tsar in 1703. Name the city.",
          "answer": "Saint Petersburg",
          "accept": ["St. Petersburg", "Petersburg", "Leningrad"],
          "comment": "Founded by Peter the Great on 27 May 1703."
        }
      ],
      "spares": [
        {
          "id": "sample-1-s1",
          "text": "SAMPLE SPARE QUESTION. Which planet of the Solar System has the shortest day?",
          "answer": "Jupiter",
          "comment": "A day on Jupiter lasts a little under 10 hours."
        }
      ]
    },
    {
      "title": "Round 2",
      "questions": [
        {
          "id": "sample-2-1",
          "text": "SAMPLE QUESTION. In 1928, Alexander Fleming returned from holiday and noticed something growing on a dish he had forgotten to clean. What did this lead to?",
          "answer": "Penicillin",
          "accept": ["Antibiotics", "The first antibiotic"],
          "comment": "Mould had killed the bacteria around it."
        },
        {
          "id": "sample-2-2",
          "text": "SAMPLE QUESTION. Its original name in 1886 meant “brain tonic and nerve medicine”; today it is sold in more than 200 countries. Two of its original ingredients gave it its name. Name the drink.",
          "answer": "Coca-Cola",
          "accept": ["Coke"],
          "comment": "Coca leaves and kola nuts."
        }
      ],
      "spares": [
        {
          "id": "sample-2-s1",
          "text": "SAMPLE SPARE QUESTION. What is the only letter that does not appear in the name of any U.S. state?",
          "answer": "Q"
        }
      ]
    }
  ]
};
