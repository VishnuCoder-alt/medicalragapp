document.addEventListener('DOMContentLoaded', () => {
    const chatForm = document.getElementById('chat-form');
    const userInput = document.getElementById('user-input');
    const chatMessages = document.getElementById('chat-messages');

    // Function to add a new message to the chat display
    function addMessage(text, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add(
            sender === 'user' ? 'user-message' : 'model-message',
            'p-3', 'rounded-xl', 'shadow-sm'
        );
        messageDiv.textContent = text;
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight; // Auto-scroll to the latest message
    }

    // Function to show a loading indicator
    function showLoading() {
        const loadingDiv = document.createElement('div');
        loadingDiv.classList.add('model-message', 'loading');
        loadingDiv.innerHTML = '<span>.</span><span>.</span><span>.</span>';
        chatMessages.appendChild(loadingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return loadingDiv;
    }

    // Handle the form submission event
    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const question = userInput.value.trim();
        
        if (question === '') return;

        // Display user's message
        addMessage(question, 'user');
        userInput.value = '';

        // Show loading indicator
        const loadingIndicator = showLoading();
        
        try {
            // The fetch request points to the /chat endpoint on your Express server
            const response = await fetch('/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question: question })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            
            // Remove the loading indicator
            chatMessages.removeChild(loadingIndicator);
            
            // Display the model's response
            addMessage(data.answer, 'model');

        } catch (error) {
            console.error('Error fetching chat response:', error);
            // Remove loading and show an error message
            chatMessages.removeChild(loadingIndicator);
            addMessage('I am unable to connect to the expert at the moment. Please try again later.', 'model');
        }
    });
});
