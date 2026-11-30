// Main booking topics and the subtopics students can choose from.
// A mentor only sees subtopics that are also listed in their teachSkills profile.
const topics = {
  'Programming': [
    'C Programming', 'C++', 'Python', 'Java', 'JavaScript', 'Git & GitHub'
  ],
  'Data Structures': [
    'Arrays', 'Linked Lists', 'Stacks', 'Queues', 'Trees', 'Searching & Sorting'
  ],
  'Web Development': [
    'HTML', 'CSS', 'HTML & CSS', 'JavaScript', 'React', 'Node.js', 'Express', 'REST APIs'
  ],
  'Database Management': [
    'DBMS Fundamentals', 'SQL', 'Database Design', 'Normalization', 'SQLite', 'MongoDB'
  ],
  'App Development': [
    'Android Basics', 'Flutter', 'React Native', 'Mobile UI Design'
  ],
  'UI/UX Design': [
    'Figma Basics', 'Wireframing', 'UI Design', 'UX Research', 'Prototyping'
  ],
  'Graphic Design': [
    'Canva', 'Adobe Photoshop', 'Adobe Illustrator', 'Poster Design'
  ],
  'Data Science': [
    'Excel for Data Analysis', 'Python for Data Analysis', 'Pandas', 'Data Visualization'
  ],
  'Cloud Computing': [
    'Cloud Fundamentals', 'AWS Basics', 'Microsoft Azure', 'Docker Basics'
  ],
  'Cybersecurity': [
    'Cybersecurity Fundamentals', 'Network Security', 'Ethical Hacking Basics', 'Cryptography Basics'
  ],
  'Productivity': [
    'Microsoft Excel', 'PowerPoint', 'Microsoft Word', 'Notion', 'Time Management'
  ],
  'Creative Skills': [
    'Illustration', 'Video Editing', 'Photography', 'Content Creation', 'Presentation Design'
  ]
};

module.exports = topics;
