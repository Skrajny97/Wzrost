-- What people write in a channel of the chat, without the System's lines
-- (src/server/chat.js, ofChannel): a guild's lines of the Kronika
-- (guild-chronicle.js) are kept in its channel, but are no part of its chat any
-- more. Every page asks for the newest message there each fifteen seconds, and
-- without this one it would read all the lines written since a person last wrote.
CREATE INDEX chat_messages_people ON chat_messages (channel, id) WHERE system = 0;
