// This script will be run within the webview itself
// It cannot access the main VS Code APIs directly.

(function () {
    const baosky = acquireBaoskyApi();

    const oldState = /** @type {{ count: number} | undefined} */ (baosky.getState());

    const counter = /** @type {HTMLElement} */ (document.getElementById('lines-of-code-counter'));
    console.log('Initial state', oldState);

    let currentCount = (oldState && oldState.count) || 0;
    counter.textContent = `${currentCount}`;

    setInterval(() => {
        counter.textContent = `${currentCount++} `;

        // Update state
        baosky.setState({ count: currentCount });

        // Alert the extension when the cat introduces a bug
        if (Math.random() < 0.1) {
            // Send a message back to the extension
            baosky.postMessage({
                command: 'alert',
                text: '🐛  on line ' + currentCount
            });
        }
    }, 1000);

    // Handle messages sent from the extension to the webview
    window.addEventListener('message', event => {
        const message = event.data; // The json data that the extension sent
        switch (message.command) {
            case 'refactor':
                currentCount = Math.ceil(currentCount * 0.5);
                counter.textContent = `${currentCount}`;
                break;
        }
    });
}());

