// Що змінилось у кошику після звірки з базою (diffCart) — блоком над списком
export function CartSyncMessages({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null

  return (
    <div role="status" style={{ border: '1px solid #f0c36d', background: '#fff8e5', padding: 12, marginBottom: 16 }}>
      <p style={{ margin: '0 0 8px', fontWeight: 600 }}>З часу додавання в кошик дещо змінилось:</p>
      <ul style={{ margin: 0, paddingLeft: 20 }}>
        {messages.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </div>
  )
}
